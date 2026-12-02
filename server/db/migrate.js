// Runs every .sql file in db/migrations, in name order (001, 002, ...). Run it with npm run migrate.

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const pool = require('../src/db');

async function run() {
    // Note to self: there is no record of which migrations already ran, so each file has to be safe to run twice (the
    // CREATE statements use IF NOT EXISTS).
    const dir = path.join(__dirname, 'migrations');
    const files = fs
        .readdirSync(dir)
        .filter((f) => f.endsWith('.sql'))
        .sort();

    for (const file of files) {
        const sql = fs.readFileSync(path.join(dir, file), 'utf8');
        await pool.query(sql);
        console.log('Applied', file);
    }

    // close the connection, otherwise the script never exits
    await pool.end();
}

run().catch((err) => {
    console.error('Migration failed:', err.message);
    process.exit(1);
});
