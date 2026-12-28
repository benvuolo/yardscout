-- Watches for one engine (Pro, 2026-12-23): "2.7", "5.9d" (that size, diesel),
-- "c6" (every 6-cylinder), "d" (every diesel), "ev". NULL = any engine, as
-- every watch saved before this. Matched against the engine the scan sends
-- with each new car (scraper/engine_text.py), kept as the sixth item of
-- arrivals.vpic_json; device and email watches carry it in their JSON.
ALTER TABLE watches ADD COLUMN engine_filter TEXT;
