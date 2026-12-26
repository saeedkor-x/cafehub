const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const config = require('../config');

const router = express.Router();

// Very small in-memory brute-force guard: max 5 failed logins per IP in 15 minutes.
const MAX_FAILED_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const loginAttempts = new Map();

function readAttempt(key, now) {
  const entry = loginAttempts.get(key);
  if (!entry) return null;
  if (entry.resetAt <= now) {
    loginAttempts.delete(key);
    return null;
  }
  return entry;
}

function registerFailure(key, now) {
  const entry = readAttempt(key, now);
  const next = entry
    ? { count: entry.count + 1, resetAt: entry.resetAt }
    : { count: 1, resetAt: now + ATTEMPT_WINDOW_MS };
  loginAttempts.set(key, next);

  // Keep the map from growing forever.
  if (loginAttempts.size > 500) {
    loginAttempts.forEach(function (value, mapKey) {
      if (value.resetAt <= now) loginAttempts.delete(mapKey);
    });
  }
}

function regenerateSession(req) {
  return new Promise(function (resolve, reject) {
    req.session.regenerate(function (error) {
      if (error) reject(error);
      else resolve();
    });
  });
}

function saveSession(req) {
  return new Promise(function (resolve, reject) {
    req.session.save(function (error) {
      if (error) reject(error);
      else resolve();
    });
  });
}

function renderLogin(res, status, data) {
  return res.status(status).render('admin/login', {
    pageTitle: 'ورود به پنل مدیریت',
    error: data.error || null,
    identifier: data.identifier || '',
  });
}

router.get('/login', function (req, res) {
  if (req.session && req.session.admin) return res.redirect('/admin');
  return renderLogin(res, 200, {});
});

router.post('/login', async function (req, res) {
  const identifier = typeof req.body.identifier === 'string' ? req.body.identifier.trim() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const now = Date.now();
  const attemptKey = req.ip || 'unknown';
  const attempt = readAttempt(attemptKey, now);

  if (attempt && attempt.count >= MAX_FAILED_ATTEMPTS) {
    return renderLogin(res, 429, {
      identifier,
      error: 'تلاش‌های ناموفق زیاد بوده است. لطفاً چند دقیقه دیگر دوباره تلاش کنید.',
    });
  }

  let admin = null;
  if (identifier && password) {
    // Parameterized query; username/email columns are case-insensitive (COLLATE NOCASE).
    admin = db.prepare('SELECT * FROM admins WHERE username = ? OR email = ?').get(identifier, identifier);
  }

  const passwordMatches = admin ? await bcrypt.compare(password, admin.password_hash) : false;

  if (!admin || !passwordMatches) {
    registerFailure(attemptKey, now);
    return renderLogin(res, 401, {
      identifier,
      error: 'نام کاربری/ایمیل یا رمز عبور نادرست است.',
    });
  }

  loginAttempts.delete(attemptKey);

  // New session ID on login prevents session fixation.
  await regenerateSession(req);
  req.session.admin = {
    id: admin.id,
    username: admin.username,
    email: admin.email,
  };
  await saveSession(req);

  return res.redirect('/admin');
});

router.post('/logout', function (req, res) {
  req.session.destroy(function () {
    res.clearCookie(config.sessionCookieName);
    res.redirect('/admin/login');
  });
});

module.exports = router;
