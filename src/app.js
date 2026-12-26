const path = require('path');
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const config = require('./config');

// Requiring db creates the database file and applies schema.sql when needed.
require('./db');

const publicRoutes = require('./routes/public');
const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');
const cafesRoutes = require('./routes/cafes');
const { requireAdmin } = require('./middleware/auth');
const { MAX_UPLOAD_MB } = require('./lib/upload');
const { isExternalUrl } = require('./lib/text');

const app = express();

app.disable('x-powered-by');
app.set('view engine', 'ejs');
app.set('views', path.join(config.root, 'views'));

/* ---------- Security headers ---------- */
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        objectSrc: ["'none'"],
        // Local development runs over http; production is expected to run behind HTTPS.
        upgradeInsecureRequests: config.isProduction ? [] : null,
      },
    },
    // Keep the referrer for same-origin requests so HTML form submissions always
    // carry a usable source for the same-origin guard below (no-referrer would
    // turn `Origin` into `null` on form POSTs in some browsers).
    referrerPolicy: { policy: 'same-origin' },
  })
);

/* ---------- Static files (existing frontend files stay where they are) ---------- */
app.use('/css', express.static(path.join(config.root, 'css')));
app.use('/js', express.static(path.join(config.root, 'js')));
app.use('/assets', express.static(path.join(config.root, 'assets')));
app.use('/admin-assets', express.static(path.join(config.root, 'admin-assets')));
app.use(
  '/uploads',
  express.static(config.uploadDir, {
    index: false,
    dotfiles: 'deny',
    maxAge: '7d',
  })
);

/* ---------- Cross-site request protection ---------- */
// Session cookies are SameSite=Lax. As an extra layer, reject state-changing requests
// whose Origin/Referer belongs to another site.
app.use(function (req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();

  const source = req.headers.origin || req.headers.referer;
  if (!source) return next(); // non-browser clients (e.g. tests or curl) have no Origin header
  if (source === 'null') {
    // Some browsers serialize Origin as "null" when the referrer policy hides it.
    // Trust the Fetch Metadata header in that case instead.
    if (req.headers['sec-fetch-site'] === 'same-origin') return next();
    return res.status(403).render('error', {
      status: 403,
      message: 'این درخواست از مبدأ نامعتبر ارسال شده است.',
    });
  }

  try {
    if (new URL(source).host !== req.headers.host) {
      return res.status(403).render('error', {
        status: 403,
        message: 'این درخواست از مبدأ نامعتبر ارسال شده است.',
      });
    }
  } catch (error) {
    return res.status(403).render('error', {
      status: 403,
      message: 'این درخواست از مبدأ نامعتبر ارسال شده است.',
    });
  }

  return next();
});

app.use(express.urlencoded({ extended: false, limit: '100kb' }));

/* ---------- Sessions ---------- */
app.use(
  session({
    name: config.sessionCookieName,
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.isProduction,
      maxAge: config.sessionMaxAgeMs,
    },
  })
);

/* ---------- Template helpers ---------- */
app.use(function (req, res, next) {
  res.locals.admin = req.session && req.session.admin ? req.session.admin : null;
  res.locals.flash = req.session && req.session.flash ? req.session.flash : null;
  if (req.session && req.session.flash) delete req.session.flash;
  res.locals.currentYear = new Date().getFullYear();
  next();
});

app.locals.formatRating = function (value) {
  return Number(value || 0).toFixed(1);
};

app.locals.formatNumber = function (value) {
  return Number(value || 0).toLocaleString('fa-IR');
};

app.locals.formatDateTime = function (value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
};

app.locals.isExternalUrl = isExternalUrl;
app.locals.maxUploadMb = MAX_UPLOAD_MB;
app.locals.maxUploadBytes = config.maxUploadBytes;

/* ---------- Routes ---------- */
app.use('/admin', authRoutes); // login / logout
app.use('/admin/cafes', requireAdmin, cafesRoutes);
app.use('/admin', requireAdmin, adminRoutes);
app.use('/', publicRoutes);

/* ---------- 404 and error handlers (never expose stack traces or internals) ---------- */
app.use(function (req, res) {
  res.status(404).render('error', {
    status: 404,
    message: 'صفحه‌ای که به دنبال آن هستید پیدا نشد.',
  });
});

app.use(function (error, req, res, next) {
  console.error(error);
  if (res.headersSent) return next(error);

  res.status(500).render('error', {
    status: 500,
    message: 'خطای غیرمنتظره‌ای رخ داد. لطفاً دوباره تلاش کنید.',
  });
});

module.exports = app;
