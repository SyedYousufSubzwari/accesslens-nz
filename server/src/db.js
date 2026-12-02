// The database connection. Every repository file requires this one.

const { Pool } = require('pg');

// One pool for the whole app. It keeps connections to Neon open and reuses them, because opening a new one each time
// is slow.
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

module.exports = pool;
