const path = require('path');

require('dotenv').config({
  path: path.resolve(__dirname, '..', '.env'),
  quiet: true,
});

const ROOT = path.resolve(__dirname, '..');
const isProduction = process.env.NODE_ENV === 'production';
const fallbackSecret = 'cafehub-local-development-secret-change-me';

if (isProduction && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.trim().length < 16)) {
  throw new Error('SESSION_SECRET must be set to a long random string in production.');
}

const parsedPort = Number.parseInt(process.env.PORT || '3000', 10);

module.exports = {
  root: ROOT,
  isProduction,
  port: Number.isInteger(parsedPort) && parsedPort > 0 ? parsedPort : 3000,
  dbPath: path.resolve(ROOT, process.env.DB_PATH || 'data/cafehub.db'),
  uploadDir: path.resolve(ROOT, process.env.UPLOAD_DIR || 'uploads'),
  maxUploadBytes: 2 * 1024 * 1024,
  sessionSecret: (process.env.SESSION_SECRET || fallbackSecret).trim(),
  sessionCookieName: 'cafehub.sid',
  sessionMaxAgeMs: 8 * 60 * 60 * 1000,
};
