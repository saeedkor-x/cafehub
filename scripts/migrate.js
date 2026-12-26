const db = require('../src/db');
const config = require('../src/config');

// Requiring src/db applies schema.sql (all statements use IF NOT EXISTS).
console.log('Database schema is up to date: ' + config.dbPath);
db.close();
