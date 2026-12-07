# Wealth Index

A Java 17+ web application built with Jakarta Servlets and embedded Apache Tomcat. Ranking data is fetched server-side from the Forbes real-time billionaires API. The public website has Home, Rankings, Wealth Sources, Countries, Insights, and About pages.

## Run locally

On Windows, optionally set the FMP key for company market details, then start the application:

```powershell
# Optional, only for company market details:
# $env:FMP_API_KEY = "your-fmp-api-key"
.\mvnw.cmd clean compile exec:java
```

On macOS or Linux:

```sh
# Optional, only for company market details:
# export FMP_API_KEY="your-fmp-api-key"
./mvnw clean compile exec:java
```

Open [http://127.0.0.1:5001](http://127.0.0.1:5001). The app binds to loopback by default. Set `PORT` or `HOST` to override the address. The administrator web page has been removed; leave `ADMIN_PASSWORD` unset for a public-only site.

The SQLite database is created at `data/billionaires.db`. Set `BILLIONAIRES_DB` to use another file. Protected write APIs remain disabled unless `ADMIN_PASSWORD` is configured; the public pages do not require an account.

## Deploy on Vercel

This Java/Tomcat application uses Vercel's Container Runtime, which is currently in Beta. The root `Dockerfile` builds the application; select the **Container** framework preset when creating the Vercel project if it is not detected automatically. Vercel routes requests to the container on `PORT`.

For a public-only site, leave `ADMIN_PASSWORD` unset. Set `FMP_API_KEY` in Vercel Project Settings only if you want the optional market-data sections; Forbes ranking data does not use this key. Never commit or expose secrets.

Vercel function filesystems are ephemeral. The container stores its SQLite database and Tomcat work files under `/tmp`; protected local edits are not durable across instance replacement or restart.

After deployment, check `https://<your-deployment>/api/billionaires`. A successful response contains ranking JSON. If it returns an error, inspect the Vercel runtime logs for the upstream status and verify that the container can reach Forbes. The UI shows an explicit unavailable state rather than substituting sample data. An FMP HTTP 402/403 affects optional market data only; check that endpoint's plan access separately.

## Pages

- `/` — landing page and live ranking summary
- `/rankings.html` — searchable and paginated provider ranking
- Selecting a billionaire in Rankings — on-demand Wikipedia biography/photo and Wikidata age, alongside Forbes ranking details
- `/wealth-sources.html` — wealth-source groups derived from the Forbes ranking
- Selecting a Wealth Sources label — optional FMP company search, market snapshot, one-year closing-price chart, company profile, latest income statement, and news for a user-confirmed public ticker
- `/countries.html` — citizenship rankings and combined wealth of the ranked individuals
- `/insights.html` — statistics calculated from the fetched response
- `/about.html` — source and data methodology

## Data and API

The server requests the Forbes real-time ranking API and caches a successful response for up to five minutes. The browser does not call Forbes directly. If the provider is unavailable, the ranking and insights display an explicit error; the application does not fall back to seeded data. Missing source fields are displayed as “Not supplied.”

FMP market features are optional and require `FMP_API_KEY` in the server environment. The key is used only by the server and is never sent to the browser. FMP plan access varies by endpoint; denied endpoints show an error in their corresponding market-data section while other available sections remain usable. A Forbes source is not automatically treated as a listed company: users search and confirm the ticker. Quotes, market capitalization, company financials, history, and news describe the selected company, not a billionaire’s personal wealth.

Wealth Sources groups ranked people by the exact wealth-source labels supplied by Forbes. Group totals combine the estimated net worth of those people; they are not company valuations. Source labels are not split or inferred.

Countries groups ranking entries by Forbes-reported citizenship. Combined country-group totals sum the estimated net worth of ranked individuals with that citizenship; they do not represent national GDP or total national wealth.

Selecting a person in Rankings loads a matching Wikipedia summary and image, plus age from Wikidata when a birth date is available. Clicking a Wealth Sources label opens Forbes group details and looks up a matching Wikipedia article. If no exact Wikipedia title is found, the lookup reports that instead of guessing. Forbes remains the source for ranking, net worth, citizenship, industry, and wealth source.

The public website is read-only. `POST`, `PUT`, and `DELETE` API requests require an authenticated session and a session-bound CSRF token. The administration UI is not included; leave `ADMIN_PASSWORD` unset to keep protected writes disabled.

The public ranking API is available at `/api/billionaires`. Authentication configuration is server-side; credentials are not stored in the repository.

Net-worth figures are estimates and are not financial advice. This educational project is not affiliated with Forbes.
