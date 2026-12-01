const { Pool } = require('pg');

// One pool is shared by the whole app. It reuses connections to Neon.
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

module.exports = pool;