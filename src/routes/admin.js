const express = require('express');
const db = require('../db');
const { validateContent, CONTENT_FIELDS } = require('../lib/validation');

const router = express.Router();

/* ---------- Dashboard ---------- */
router.get('/', function (req, res) {
  const totalCafes = db.prepare('SELECT COUNT(*) AS count FROM cafes').get().count;
  const activeCafes = db.prepare('SELECT COUNT(*) AS count FROM cafes WHERE is_active = 1').get().count;
  const inactiveCafes = totalCafes - activeCafes;

  const averageRow = db.prepare('SELECT AVG(rating) AS average FROM cafes').get();
  const averageRating = averageRow && averageRow.average !== null ? Number(averageRow.average).toFixed(1) : '—';

  const pageViewsRow = db.prepare("SELECT value FROM site_stats WHERE key = 'page_views'").get();
  const pageViews = pageViewsRow ? Number(pageViewsRow.value) : 0;

  const recentCafes = db.prepare('SELECT * FROM cafes ORDER BY updated_at DESC, id DESC LIMIT 5').all();
  const content = db.prepare('SELECT updated_at FROM site_content WHERE id = 1').get();

  res.render('admin/dashboard', {
    pageTitle: 'داشبورد',
    activeNav: 'dashboard',
    stats: {
      totalCafes,
      activeCafes,
      inactiveCafes,
      averageRating,
      pageViews,
    },
    recentCafes,
    contentUpdatedAt: content ? content.updated_at : null,
  });
});

/* ---------- Landing page content management ---------- */
router.get('/content', function (req, res) {
  const content = db.prepare('SELECT * FROM site_content WHERE id = 1').get();

  if (!content) {
    return res.status(503).render('error', {
      status: 503,
      message: 'محتوای سایت هنوز ایجاد نشده است. لطفاً دستور «npm run db:seed» را اجرا کنید.',
    });
  }

  res.render('admin/content', {
    pageTitle: 'مدیریت محتوای سایت',
    activeNav: 'content',
    values: content,
    errors: {},
  });
});

router.post('/content', function (req, res) {
  const { values, errors } = validateContent(req.body);

  if (Object.keys(errors).length > 0) {
    return res.status(422).render('admin/content', {
      pageTitle: 'مدیریت محتوای سایت',
      activeNav: 'content',
      values,
      errors,
    });
  }

  const assignments = CONTENT_FIELDS.map(function (field) {
    return field + ' = ?';
  }).join(', ');
  const updateValues = CONTENT_FIELDS.map(function (field) {
    return values[field];
  });

  db.prepare('UPDATE site_content SET ' + assignments + ', updated_at = ? WHERE id = 1').run(
    ...updateValues,
    new Date().toISOString()
  );

  req.session.flash = {
    type: 'success',
    message: 'تغییرات محتوای سایت با موفقیت ذخیره شد و در صفحه اصلی نمایش داده می‌شود.',
  };
  res.redirect('/admin/content');
});

module.exports = router;
