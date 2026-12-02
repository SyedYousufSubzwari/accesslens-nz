-- Tables for AccessLens NZ (Section 4.4). Every CREATE uses IF NOT EXISTS, so running this twice is safe.
-- Reminder: only two indexes are made at the bottom. The other three in Table 4.3 are not created yet.

CREATE TABLE IF NOT EXISTS users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email varchar(254) NOT NULL UNIQUE,
    password_hash varchar(255) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
    id char(64) PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS scans (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    url text NOT NULL,
    status varchar(10) NOT NULL DEFAULT 'queued'
        CHECK (status IN ('queued', 'running', 'complete', 'failed')),
    error_message text,
    baseline_scan_id uuid REFERENCES scans(id),
    engine_version varchar(20),
    total_affected integer,
    queued_at timestamptz NOT NULL DEFAULT now(),
    started_at timestamptz,
    completed_at timestamptz
);

CREATE TABLE IF NOT EXISTS violations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    scan_id uuid NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
    rule_id varchar(100) NOT NULL,
    wcag_criterion varchar(20),
    impact varchar(10) NOT NULL
        CHECK (impact IN ('minor', 'moderate', 'serious', 'critical')),
    affected_count integer NOT NULL,
    priority_score numeric(6,2) NOT NULL,
    priority_band varchar(10) NOT NULL CHECK (priority_band IN ('first', 'next', 'later')),
    effort_band varchar(6) NOT NULL CHECK (effort_band IN ('low', 'medium', 'high'))
);

CREATE TABLE IF NOT EXISTS affected_elements (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    violation_id uuid NOT NULL REFERENCES violations(id) ON DELETE CASCADE,
    css_selector text NOT NULL,
    html_snippet varchar(200) NOT NULL
);

CREATE TABLE IF NOT EXISTS rule_guidance (
    rule_id varchar(100) PRIMARY KEY,
    title text NOT NULL,
    what_is_wrong text NOT NULL,
    who_it_affects text NOT NULL,
    fix_steps jsonb NOT NULL,
    builder_notes jsonb,
    effort_band varchar(6) NOT NULL DEFAULT 'medium',
    barrier_weight numeric(3,2) NOT NULL DEFAULT 1.00
);

CREATE TABLE IF NOT EXISTS comparisons (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    baseline_scan_id uuid NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
    new_scan_id uuid NOT NULL UNIQUE REFERENCES scans(id) ON DELETE CASCADE,
    fixed_count integer NOT NULL,
    remaining_count integer NOT NULL,
    new_count integer NOT NULL,
    element_change integer NOT NULL
);

CREATE TABLE IF NOT EXISTS comparison_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    comparison_id uuid NOT NULL REFERENCES comparisons(id) ON DELETE CASCADE,
    rule_id varchar(100) NOT NULL,
    status varchar(9) NOT NULL CHECK (status IN ('fixed', 'remaining', 'new')),
    before_count integer NOT NULL,
    after_count integer NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_scans_queue ON scans (status, queued_at);
CREATE INDEX IF NOT EXISTS idx_violations_scan ON violations (scan_id);