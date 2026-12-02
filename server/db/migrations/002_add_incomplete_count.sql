-- How many items axe-core could not decide on its own, so a person has to check them. Added after the first version,
-- which is why it is its own migration.
ALTER TABLE scans ADD COLUMN IF NOT EXISTS incomplete_count integer;