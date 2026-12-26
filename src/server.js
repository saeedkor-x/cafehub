const app = require('./app');
const config = require('./config');

const server = app.listen(config.port, function () {
  console.log('CafeHub is running at http://localhost:' + config.port);
  console.log('Admin panel:         http://localhost:' + config.port + '/admin/login');
  console.log('Database:            ' + config.dbPath);
});

server.on('error', function (error) {
  if (error.code === 'EADDRINUSE') {
    console.error('Port ' + config.port + ' is already in use. Set PORT in .env to another port.');
  } else {
    console.error('Server failed to start:', error.message);
  }
  process.exitCode = 1;
});
