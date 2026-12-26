const express = require('express');
const db = require('../db');
const {
  truncateText,
  buildHighlightedTitle,
  makeTelHref,
  isExternalUrl,
} = require('../lib/text');

const router = express.Router();

/** Public landing page: all content and active cafes are read from the database. */
router.get('/', function (req, res) {
  const content = db.prepare('SELECT * FROM site_content WHERE id = 1').get();

  if (!content) {
    return res.status(503).render('error', {
      status: 503,
      message: 'سایت هنوز راه‌اندازی نشده است. لطفاً دستور «npm run db:seed» را اجرا کنید.',
    });
  }

  // Simple website statistic shown in the admin dashboard.
  db.prepare("UPDATE site_stats SET value = value + 1 WHERE key = 'page_views'").run();

  const rows = db.prepare('SELECT * FROM cafes WHERE is_active = 1 ORDER BY id ASC').all();
  const cafes = rows.map(function (cafe) {
    return {
      ...cafe,
      short_description: cafe.short_description || truncateText(cafe.description, 88),
      image_alt: cafe.image_alt || 'تصویر کافه ' + cafe.name,
    };
  });

  res.set('Cache-Control', 'no-cache');

  res.render('index', {
    content,
    cafes,
    heroTitleHtml: buildHighlightedTitle(content.hero_title, content.hero_title_highlight),
    telHref: makeTelHref(content.phone),
    firstImage: cafes.length ? cafes[0].image_path : '/assets/05-coffee-feature-redesigned.webp',
    isExternalUrl,
  });
});

module.exports = router;
