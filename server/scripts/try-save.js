// Dev tool: node scripts/try-save.js https://some-site.com
// Makes a test user and a scan, runs it, and prints what got saved. Handy to check the whole path (runner, scoring,
// database) without the website.
require('dotenv').config();
const pool = require('../src/db');
const scanRepository = require('../src/repositories/scanRepository');
const { processScan } = require('../src/services/scanService');
const { closeBrowser } = require('../src/services/scanRunner');

async function main() {
    const url = process.argv[2];
    if (!url) {
        console.log('Usage: node scripts/try-save.js https://some-site.com');
        return;
    }

    try {
        // Make (or find) a test user. It is a dev script, so it talks to the database directly. Remember: this
        // test@accesslens.local user stays in the database, so delete it before I share the site.
        const user = await pool.query(
            `INSERT INTO users (email, password_hash)
        VALUES ('test@accesslens.local', 'not-a-real-hash')
        ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
        RETURNING id`
        );

        const scan = await scanRepository.createScan({ userId: user.rows[0].id, url });
        console.log('Created scan', scan.id);

        await processScan(scan.id);

        const saved = await scanRepository.getScanById(scan.id);
        console.log('Status:', saved.status, saved.error_message || '');
        console.log('Total affected:', saved.total_affected, '| needs a human check:', saved.incomplete_count);

        const rows = await pool.query(
            `SELECT rule_id, impact, affected_count, priority_score, priority_band, effort_band
        FROM violations WHERE scan_id = $1 ORDER BY priority_score DESC`,
            [scan.id]
        );
        console.table(rows.rows);
    } finally {
        await closeBrowser();
        await pool.end();
    }
}

main();
