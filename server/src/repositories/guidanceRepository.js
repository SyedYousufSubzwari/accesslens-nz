// Repository: the only file that reads the rule_guidance table.
const pool = require('../db');

// Returns a Map from rule ID to its effort band and barrier weight. This is all the scoring needs.
// Example: 'image-alt' -> { effortBand: 'low', barrierWeight: 1.5 }
async function getAllGuidanceRules() {
    const result = await pool.query('SELECT rule_id, effort_band, barrier_weight FROM rule_guidance');

    const rules = new Map();
    for (const row of result.rows) {
        rules.set(row.rule_id, {
            effortBand: row.effort_band,
            // pg gives numeric columns back as text (like "1.50") to avoid rounding errors,
            // so I turn it into a real number before it goes into the maths.
            barrierWeight: Number(row.barrier_weight),
        });
    }
    return rules;
}

module.exports = { getAllGuidanceRules };
