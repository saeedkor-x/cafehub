const fs = require('fs');
const path = require('path');
const config = require('../src/config');

// Remove the local SQLite database and previously uploaded cafe images,
// then recreate the schema and initial seed data.
['', '-wal', '-shm', '-journal'].forEach(function (suffix) {
  const file = config.dbPath + suffix;
  if (fs.existsSync(file)) fs.unlinkSync(file);
});

const uploadedCafesDir = path.join(config.uploadDir, 'cafes');
if (fs.existsSync(uploadedCafesDir)) {
  fs.readdirSync(uploadedCafesDir).forEach(function (entry) {
    if (entry === '.gitkeep') return;
    const filePath = path.join(uploadedCafesDir, entry);
    if (fs.statSync(filePath).isFile()) fs.unlinkSync(filePath);
  });
}

const { seed } = require('./seed');

seed()
  .then(function (result) {
    console.log('Database reset and seeded successfully: ' + result.databasePath);
    console.log('Admin username: ' + result.admin.username);
    console.log('Admin email:    ' + result.admin.email);
    if (result.admin.usingDevPassword) {
      console.log('Admin password: ' + require('./seed').DEV_DEFAULTS.password + '  (local development default)');
    } else {
      console.log('Admin password: (value of ADMIN_PASSWORD from the environment / .env)');
    }
    require('../src/db').close();
  })
  .catch(function (error) {
    console.error('Reset failed:', error.message);
    if (error.code === 'EBUSY' || error.code === 'EPERM') {
      console.error('Stop the running server before resetting the database.');
    }
    process.exitCode = 1;
  });
