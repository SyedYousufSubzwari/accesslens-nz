// Repository for comparisons: the only file that talks to the database about them.
const pool = require('../db'); // None

// How many elements each rule affects in one scan. That is all I need to compare two scans.
async function getViolationCounts(scanId) {
    const result = await pool.query('SELECT rule_id, affected_count FROM violations WHERE scan_id = $1', [scanId]);
    return result.rows;
}

// Saves a comparison and its items together in one transaction, so I never end up with half of one.
async function saveComparison(baselineScanId, newScanId, comparison) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // new_scan_id is unique. If two requests try to save at the same moment (like a double click),
        // ON CONFLICT DO NOTHING lets the first win and the second does nothing.
        const result = await client.query(
            `INSERT INTO comparisons
            (baseline_scan_id, new_scan_id, fixed_count, remaining_count, new_count, element_change)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (new_scan_id) DO NOTHING
        RETURNING id`,
            [
                baselineScanId,
                newScanId,
                comparison.fixedCount,
                comparison.remainingCount,
                comparison.newCount,
                comparison.elementChange,
            ]
        );

        if (result.rowCount === 0) {
            await client.query('ROLLBACK'); // someone else saved it first
            return;
        }

        const comparisonId = result.rows[0].id;
        for (const item of comparison.items) {
            await client.query(
                `INSERT INTO comparison_items (comparison_id, rule_id, status, before_count, after_count)
            VALUES ($1, $2, $3, $4, $5)`,
                [comparisonId, item.ruleId, item.status, item.beforeCount, item.afterCount]
            );
        }

        await client.query('COMMIT');
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release(); // always give the connection back to the pool
    }
}

// Loads a saved comparison with a simple title for each item. Returns null if there is none.
// The title join works the same as the report one: a rule with no guidance uses the 'fallback' entry.
async function getComparison(newScanId) {
    const main = await pool.query('SELECT * FROM comparisons WHERE new_scan_id = $1', [newScanId]);
    if (main.rows.length === 0) return null;
    const comparison = main.rows[0];

    const items = await pool.query(
        `SELECT i.rule_id, i.status, i.before_count, i.after_count, g.title
        FROM comparison_items i
        LEFT JOIN rule_guidance g ON g.rule_id = CASE
        WHEN EXISTS (SELECT 1 FROM rule_guidance WHERE rule_id = i.rule_id) THEN i.rule_id
        ELSE 'fallback'
        END
        WHERE i.comparison_id = $1
        ORDER BY (i.before_count + i.after_count) DESC, i.rule_id ASC`,
        [comparison.id]
    );

    return { ...comparison, items: items.rows };
}

module.exports = { getViolationCounts, saveComparison, getComparison };
