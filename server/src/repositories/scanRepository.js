// Repository: the only code that reads and writes the scans, violations
// and affected_elements tables. It contains no business rules, only database calls.
const pool = require('../db');

// Postgres cannot store the null character in text, so we remove it just in case a page contains one.
function clean(text) {
    return String(text).replace(/\u0000/g, '');
}

// Adds a new scan in the 'queued' state and returns its row.
async function createScan({ userId, url, baselineScanId = null }) {
    const result = await pool.query(
        `INSERT INTO scans (user_id, url, baseline_scan_id)
        VALUES ($1, $2, $3)
        RETURNING *`,
        [userId, url, baselineScanId]
    );
    return result.rows[0];
}

async function getScanById(scanId) {
    const result = await pool.query('SELECT * FROM scans WHERE id = $1', [scanId]);
    return result.rows[0] || null; // null if there is no such scan
}

async function markRunning(scanId) {
    await pool.query(
        "UPDATE scans SET status = 'running', started_at = now() WHERE id = $1",
        [scanId]
    );
}

async function markFailed(scanId, message) {
    await pool.query(
        "UPDATE scans SET status = 'failed', error_message = $2, completed_at = now() WHERE id = $1",
        [scanId, message]
    );
}

// Saves all the results of one scan in a single transaction.
// A transaction means "all or nothing": if any step fails, none of it is saved,
// so we never end up with a half-saved scan.
async function saveResults(scanId, { engineVersion, incompleteCount, violations }) {
  const client = await pool.connect(); // a transaction needs one dedicated connection
    try {
        await client.query('BEGIN');

        let totalAffected = 0;
        for (const v of violations) {
        // Save the violation and get its new ID back.
        const inserted = await client.query(
            `INSERT INTO violations
            (scan_id, rule_id, wcag_criterion, impact, affected_count,
                priority_score, priority_band, effort_band)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            RETURNING id`,
            [scanId, v.ruleId, v.wcagCriterion, v.impact, v.affectedCount,
            v.priorityScore, v.priorityBand, v.effortBand]
        );
        const violationId = inserted.rows[0].id;

        // Save all the example elements for this violation in ONE query.
        // unnest() turns two lists into rows, which is faster than 50 separate inserts.
        if (v.elements.length > 0) {
            await client.query(
            `INSERT INTO affected_elements (violation_id, css_selector, html_snippet)
            SELECT $1::uuid, t.selector, t.snippet
            FROM unnest($2::text[], $3::text[]) AS t(selector, snippet)`,
            [
                violationId,
                v.elements.map((e) => clean(e.selector)),
                v.elements.map((e) => clean(e.html)),
            ]
            );
        }
        totalAffected += v.affectedCount;
        }

        // Mark the scan finished and store its summary numbers.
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

module.exports = { createScan, getScanById, markRunning, markFailed, saveResults };