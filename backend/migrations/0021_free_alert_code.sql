-- Free emailed alert: a 6-digit code in the confirmation email (owner
-- 2026-12-25: "Yes, add the code"). Typed on the page where the alert was
-- asked for, it does what the link in the same email does (free_email_alert.js
-- handleFreeAlertCode). confirm_code_hash = keyed hash of the newest email's
-- code (never the code itself), valid until confirm_expires_at;
-- confirm_code_tries = codes tried against it (at most 6, then only the link).
-- (0020 belongs to the engine-alerts branch, hub/engine-alerts-1223.)
ALTER TABLE free_email_alerts ADD COLUMN confirm_code_hash TEXT;
ALTER TABLE free_email_alerts ADD COLUMN confirm_code_tries INTEGER NOT NULL DEFAULT 0;
