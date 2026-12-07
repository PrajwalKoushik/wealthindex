FROM maven:3.9.9-eclipse-temurin-17 AS build
WORKDIR /workspace
COPY pom.xml .
COPY src ./src
RUN mvn -B -DskipTests package dependency:copy-dependencies \
    -DincludeScope=runtime -DoutputDirectory=target/dependency

FROM eclipse-temurin:17-jre
WORKDIR /app
COPY --from=build /workspace/target/classes ./classes
COPY --from=build /workspace/target/dependency ./lib
COPY --from=build /workspace/src/main/webapp ./webapp
ENV HOST=0.0.0.0
ENV PORT=80
ENV BILLIONAIRES_DB=/tmp/billionaires.db
ENV TOMCAT_BASE_DIR=/tmp/tomcat
EXPOSE 80
ENTRYPOINT ["java", "-Dweb.root=/app/webapp", "-cp", "/app/classes:/app/lib/*", "com.wealthrankings.Application"]
