// Repository: the only code that reads the rule_guidance table.
const pool = require('../db');

// Returns a Map from rule ID to its effort band and barrier weight.
// Example: 'image-alt' -> { effortBand: 'low', barrierWeight: 1.5 }
async function getAllGuidanceRules() {
    const result = await pool.query(
        'SELECT rule_id, effort_band, barrier_weight FROM rule_guidance'
    );

    const rules = new Map();
    for (const row of result.rows) {
        rules.set(row.rule_id, {
        effortBand: row.effort_band,
        // The pg library returns numeric columns as TEXT (like "1.50") to avoid rounding errors,
        // so we convert it to a real number before we use it in maths.
        barrierWeight: Number(row.barrier_weight),
        });
    }
    return rules;
}

module.exports = { getAllGuidanceRules };