-- Free emailed alert: ONE "nothing within 50 mi yet" note per watch (owner
-- 2026-12-09: "Yes, add the 14-day note"). A confirmed watch that has had no
-- alert email for 14 days since it was set gets one short note listing the
-- closest matching arrivals farther away (free_email_alert.js
-- sendFreeAlertQuietNotes). quiet_note_at = when that note was tried; a watch
-- set later (watch_set_at > quiet_note_at) may get its own note.
ALTER TABLE free_email_alerts ADD COLUMN quiet_note_at TEXT;
