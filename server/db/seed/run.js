// Loads the guidance entries into the rule_guidance table. Run it with npm run seed.
// Safe to run again: it updates the rows that exist, so I can edit the wording in guidance.js and run it again.
require('dotenv').config();
const pool = require('../../src/db');
const { guidanceEntries } = require('./guidance');

async function run() {
    for (const entry of guidanceEntries) {
        await pool.query(
            `INSERT INTO rule_guidance
            (rule_id, title, what_is_wrong, who_it_affects, fix_steps, builder_notes, effort_band, barrier_weight)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (rule_id) DO UPDATE SET
            title = EXCLUDED.title,
            what_is_wrong = EXCLUDED.what_is_wrong,
            who_it_affects = EXCLUDED.who_it_affects,
            fix_steps = EXCLUDED.fix_steps,
            builder_notes = EXCLUDED.builder_notes,
            effort_band = EXCLUDED.effort_band,
            barrier_weight = EXCLUDED.barrier_weight`,
            [
                entry.ruleId,
                entry.title,
                entry.whatIsWrong,
                entry.whoItAffects,
                // pg turns JavaScript arrays into Postgres arrays, but these columns are
                // jsonb. So I turn them into JSON text myself.
                JSON.stringify(entry.fixSteps),
                entry.builderNotes ? JSON.stringify(entry.builderNotes) : null,
                entry.effortBand,
                entry.barrierWeight,
            ]
        );
        console.log('Saved guidance for', entry.ruleId);
    }
    await pool.end();
}

run().catch((err) => {
    console.error('Seeding failed:', err.message);
    process.exit(1);
});
