# Phase 2 update — replace these files in GitHub (keep YOUR wrangler.toml)

Replace in the repo: index.html, worker.js, schema.sql. Add: migration.sql.

## 1. Database (once)
D1 > trustworth > Console > paste migration.sql > Execute.
(If you see "duplicate column" for a line, that column already exists; run the others.)

## 2. wrangler.toml — add these lines (do not replace your file)
Under compatibility_date add:   keep_vars = true
(prevents deploys from deleting variables you set in the dashboard)
Change name to:  name = "trustworthy-repair-s"

## 3. Photo uploads (optional, needs R2)
Cloudflare > R2 > Create bucket `trustworth-files`, then add to wrangler.toml:

[[r2_buckets]]
binding = "FILES"
bucket_name = "trustworth-files"

Do NOT add this before the bucket exists, or the deploy fails.

## 4. Email alerts (optional, free Resend account)
Create a Resend account, verify a sender, copy the API key. Add as Secrets: RESEND_KEY, MAIL_FROM (e.g. "TRUSTWORTH <info@yourdomain.com>"), ADMIN_EMAIL (your inbox).
Without these the site works; emails are simply skipped.

## 5. Admin login problems
Add ADMIN_PASSWORD and ADMIN_SECRET under Settings > Variables and Secrets as type SECRET, then redeploy. The login box now shows the exact error.
