require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('./pool');

async function initDatabase() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');
  await pool.query(sql);
  console.log('[DB] Schema initialized successfully.');
}

if (require.main === module) {
  initDatabase()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[DB] Schema init failed:', err);
      process.exit(1);
    });
}

module.exports = { initDatabase };
