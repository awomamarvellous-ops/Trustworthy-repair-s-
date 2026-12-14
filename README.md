# TRUSTWORTH REPAIRS — launch guide (flat folder, one Cloudflare Worker)

Files: index.html (site), worker.js (site server + booking/admin API), schema.sql, wrangler.toml.

## 1. Database
Cloudflare > Storage & Databases > D1 > Create database `trustworth`.
Console tab > paste schema.sql > Execute.
Copy the database ID into wrangler.toml (database_id).

## 2. GitHub
Create a private repo, upload ALL these files (no folders needed), commit.

## 3. Deploy
Workers & Pages > Create > Import a repository > pick the repo.
Build command: leave empty. Deploy command: npx wrangler deploy

## 4. Secrets
Worker > Settings > Variables and Secrets > add as Secrets:
- ADMIN_PASSWORD = long password only you know
- ADMIN_SECRET = any random string, 40+ characters
Redeploy.

## 5. Test
Open your *.workers.dev address. Submit a booking from a phone. Open /#lg, sign in, change its status. Check the tracker.

## 6. Domain
Worker > Settings > Domains & Routes > Add custom domain.

Before announcing: add real phone/WhatsApp/address in index.html, real photos, and your fee/warranty/service-area wording.
