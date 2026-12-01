-- How many items axe-core could not decide automatically, so a person must check them.
ALTER TABLE scans ADD COLUMN IF NOT EXISTS incomplete_count integer;