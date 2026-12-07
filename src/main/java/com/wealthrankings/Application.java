package com.wealthrankings;

import org.apache.catalina.Context;
import org.apache.catalina.connector.Connector;
import org.apache.catalina.servlets.DefaultServlet;
import org.apache.catalina.startup.Tomcat;
import org.apache.tomcat.util.descriptor.web.FilterDef;
import org.apache.tomcat.util.descriptor.web.FilterMap;

import java.nio.file.Path;

public final class Application {
    private Application() {
    }

    public static void main(String[] args) throws Exception {
        String host = System.getenv().getOrDefault("HOST", "127.0.0.1");
        int port = Integer.parseInt(System.getenv().getOrDefault("PORT", "5001"));
        Path databasePath = Path.of(System.getenv().getOrDefault("BILLIONAIRES_DB", "data/billionaires.db"));
        String webRoot = System.getProperty("web.root", "src/main/webapp");

        BillionaireRepository repository = new BillionaireRepository(databasePath);
        BillionaireService billionaireService = new BillionaireService(new ForbesClient(), repository);
        Tomcat tomcat = new Tomcat();
        tomcat.setHostname(host);
        tomcat.setPort(port);
        tomcat.setBaseDir(System.getenv().getOrDefault("TOMCAT_BASE_DIR", "target/tomcat"));
        Connector connector = tomcat.getConnector();
        connector.setProperty("address", host);

        Context context = tomcat.addContext("", Path.of(webRoot).toAbsolutePath().toString());
        context.addWelcomeFile("index.html");
        context.setSessionTimeout(30);
        context.addMimeMapping("js", "application/javascript");
        context.addMimeMapping("css", "text/css");
        Tomcat.addServlet(context, "default", new DefaultServlet());
        context.addServletMappingDecoded("/", "default");
        Tomcat.addServlet(context, "billionaireApi", new BillionaireApiServlet(billionaireService));
        context.addServletMappingDecoded("/api/billionaires/*", "billionaireApi");
        Tomcat.addServlet(context, "adminAuth", new AdminAuthServlet());
        context.addServletMappingDecoded("/api/auth/*", "adminAuth");
        Tomcat.addServlet(context, "profileApi", new ProfileApiServlet(new PublicProfileClient()));
        context.addServletMappingDecoded("/api/profile", "profileApi");
        Tomcat.addServlet(context, "marketApi", new MarketApiServlet(new FmpMarketClient()));
        context.addServletMappingDecoded("/api/market/*", "marketApi");
        FilterDef adminFilter = new FilterDef();
        adminFilter.setFilterName("adminWriteAuthorization");
        adminFilter.setFilterClass(AdminAuthFilter.class.getName());
        adminFilter.setFilter(new AdminAuthFilter());
        context.addFilterDef(adminFilter);
        FilterMap adminFilterMapping = new FilterMap();
        adminFilterMapping.setFilterName("adminWriteAuthorization");
        adminFilterMapping.addURLPattern("/api/billionaires/*");
        context.addFilterMapBefore(adminFilterMapping);

        tomcat.start();
        System.out.println("Billionaire Statistics is running at http://" + host + ":" + port);
        tomcat.getServer().await();
    }
}
