// Repository: the only file that reads and writes the scans, violations
// and affected_elements tables. No business rules in here, only database calls.
const pool = require('../db');

// Postgres cannot store the null character in text, so I strip it out in case a scanned page has one.
function clean(text) {
    return String(text).replace(/\u0000/g, '');
}

// Adds a new scan to the queue (status starts as queued).
// baselineScanId is only set for a rescan. It points at the earlier scan to compare against.
async function createScan({ userId, url, baselineScanId = null }) {
    const result = await pool.query(
        "INSERT INTO scans (user_id, url, status, baseline_scan_id) VALUES ($1, $2, 'queued', $3) RETURNING *",
        [userId, url, baselineScanId]
    );
    return result.rows[0];
}

// Gets a scan by ID, no matter whose it is. Only the worker and the batch tool use this. Anything a user asks for
// goes through getScanForUser.
async function getScanById(scanId) {
    const result = await pool.query('SELECT * FROM scans WHERE id = $1', [scanId]);
    return result.rows[0] || null; // null if there is no such scan
}

// Marks a scan as running and records when it started (the scan time in the experiments is completed_at minus this).
async function markRunning(scanId) {
    await pool.query("UPDATE scans SET status = 'running', started_at = now() WHERE id = $1", [scanId]);
}

// Marks a scan as failed and saves the message the user will see.
async function markFailed(scanId, message) {
    await pool.query("UPDATE scans SET status = 'failed', error_message = $2, completed_at = now() WHERE id = $1", [
        scanId,
        message,
    ]);
}

// Saves all the results of one scan in a single transaction.
// A transaction means all or nothing: if any step fails none of it is saved,
// so I never end up with a half saved scan.
async function saveResults(scanId, { engineVersion, incompleteCount, violations }) {
    const client = await pool.connect(); // a transaction needs one connection to itself
    try {
        await client.query('BEGIN');

        let totalAffected = 0;
        for (const v of violations) {
            // Save the violation and get its new ID back, the elements need it.
            const inserted = await client.query(
                `INSERT INTO violations
            (scan_id, rule_id, wcag_criterion, impact, affected_count,
                priority_score, priority_band, effort_band)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            RETURNING id`,
                [
                    scanId,
                    v.ruleId,
                    v.wcagCriterion,
                    v.impact,
                    v.affectedCount,
                    v.priorityScore,
                    v.priorityBand,
                    v.effortBand,
                ]
            );
            const violationId = inserted.rows[0].id;

            // Save all the example elements for this violation in one query.
            // unnest() turns two lists into rows, which is a lot faster than 50 separate inserts.
            if (v.elements.length > 0) {
                await client.query(
                    `INSERT INTO affected_elements (violation_id, css_selector, html_snippet)
            SELECT $1::uuid, t.selector, t.snippet
            FROM unnest($2::text[], $3::text[]) AS t(selector, snippet)`,
                    [violationId, v.elements.map((e) => clean(e.selector)), v.elements.map((e) => clean(e.html))]
                );
            }
            totalAffected += v.affectedCount;
        }

        // Mark the scan finished and save its summary numbers.
        await client.query(
            `UPDATE scans
        SET status = 'complete', engine_version = $2, total_affected = $3,
            incomplete_count = $4, completed_at = now()
        WHERE id = $1`,
            [scanId, engineVersion, totalAffected, incompleteCount]
        );

        await client.query('COMMIT');
    } catch (err) {
        await client.query('ROLLBACK'); // undo everything from this transaction
        throw err;
    } finally {
        client.release(); // always give the connection back to the pool
    }
}

// How many scans has this user started in the last hour? This is the rate limit check.
// count(*) comes back as text, so ::int turns it into a normal number.
async function countRecentScans(userId) {
    const result = await pool.query(
        "SELECT count(*)::int AS total FROM scans WHERE user_id = $1 AND queued_at > now() - interval '1 hour'",
        [userId]
    );
    return result.rows[0].total;
}

// Returns the scan only if it belongs to this user. Someone else's scan looks like it does not exist, which is the
// TC-14 behaviour.
async function getScanForUser(scanId, userId) {
    const result = await pool.query('SELECT * FROM scans WHERE id = $1 AND user_id = $2', [scanId, userId]);
    return result.rows[0] || null;
}

// How many scans are in front of this one (queued earlier, or running right now)? Counts every user, because the
// worker is shared.
async function countScansAhead(scan) {
    const result = await pool.query(
        "SELECT count(*)::int AS total FROM scans WHERE status IN ('queued', 'running') AND queued_at < $1",
        [scan.queued_at]
    );
    return result.rows[0].total;
}

// Takes the oldest queued scan and marks it running, in one step.
// FOR UPDATE SKIP LOCKED means two workers could never grab the same scan (matters if the local server and Render run
// together).
// ORDER BY queued_at gives first in, first out (FIFO).
async function claimNextQueuedScan() {
    const result = await pool.query(
        `UPDATE scans SET status = 'running', started_at = now()
        WHERE id = (
        SELECT id FROM scans WHERE status = 'queued'
        ORDER BY queued_at ASC LIMIT 1
        FOR UPDATE SKIP LOCKED
        )
        RETURNING *`
    );
    return result.rows[0] || null; // null when the queue is empty
}

// If the server stopped in the middle of a scan, that scan is stuck as running.
// At startup I put those back in the queue so they run again.
async function resetStuckScans() {
    const result = await pool.query("UPDATE scans SET status = 'queued', started_at = NULL WHERE status = 'running'");
    return result.rowCount;
}

// Loads every violation of a scan together with its simple guidance.
// Sorted with the highest score first. A tie goes to the rule that affects more elements,
// then to the rule ID, so the order is the same every time the page is loaded.
async function getReportViolations(scanId) {
    const result = await pool.query(
        `SELECT v.id, v.rule_id, v.wcag_criterion, v.impact, v.affected_count,
                v.priority_score, v.priority_band, v.effort_band,
                g.title, g.what_is_wrong, g.who_it_affects, g.fix_steps, g.builder_notes
        FROM violations v
        LEFT JOIN rule_guidance g ON g.rule_id = CASE
        -- if there is guidance for this rule use it, if not use the 'fallback' entry.
        WHEN EXISTS (SELECT 1 FROM rule_guidance WHERE rule_id = v.rule_id) THEN v.rule_id
        ELSE 'fallback'
        END
        WHERE v.scan_id = $1
        ORDER BY v.priority_score DESC, v.affected_count DESC, v.rule_id ASC`,
        [scanId]
    );
    return result.rows;
}

// Loads the stored elements (up to 50 per violation) for every violation in the scan.
// Elements belong to violations, so I join through the violations table to get to this scan.
async function getReportElements(scanId) {
    const result = await pool.query(
        `SELECT e.violation_id, e.css_selector, e.html_snippet
        FROM affected_elements e
        JOIN violations v ON v.id = e.violation_id
        WHERE v.scan_id = $1`,
        [scanId]
    );
    return result.rows;
}

module.exports = {
    createScan,
    getScanById,
    markRunning,
    markFailed,
    saveResults,
    countRecentScans,
    getScanForUser,
    countScansAhead,
    claimNextQueuedScan,
    resetStuckScans,
    getReportViolations,
    getReportElements,
};
