require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const { Pool, types } = require('pg');

// Mantener DATE (OID 1082) e INT8/BIGINT (OID 20) limpios para JSON
types.setTypeParser(1082, (val) => val);
types.setTypeParser(20, (val) => parseInt(val, 10));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

module.exports = pool;
