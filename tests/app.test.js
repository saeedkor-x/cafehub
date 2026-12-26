const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const request = require('supertest');

/* ------------------------------------------------------------------
   Isolated test environment (temporary SQLite database + uploads folder).
   Must be configured before requiring src/config.js / src/app.js.
   ------------------------------------------------------------------ */
const PROJECT_ROOT = path.resolve(__dirname, '..');
const TEMP_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'cafehub-test-'));
const DB_PATH = path.join(TEMP_ROOT, 'test.db');
const UPLOAD_DIR = path.join(TEMP_ROOT, 'uploads');

process.env.NODE_ENV = 'test';
process.env.DB_PATH = DB_PATH;
process.env.UPLOAD_DIR = UPLOAD_DIR;
process.env.SESSION_SECRET = 'cafehub-test-session-secret-0123456789';
process.env.ADMIN_USERNAME = 'testadmin';
process.env.ADMIN_EMAIL = 'testadmin@example.test';
process.env.ADMIN_PASSWORD = 'TestPass@12345';

const app = require('../src/app');
const db = require('../src/db');
const { seed } = require('../scripts/seed');

const ADMIN_USERNAME = process.env.ADMIN_USERNAME;
const ADMIN_EMAIL = process.env.ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

// A real 1x1 transparent PNG (used as an upload fixture).
const PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lQhZ7QAAAABJRU5ErkJggg==',
  'base64'
);
const FAKE_IMAGE_BUFFER = Buffer.from('<html>not an image</html>');
const TOO_LARGE_BUFFER = Buffer.alloc(2 * 1024 * 1024 + 128, 0x41);

function uploadedDirectory() {
  return path.join(UPLOAD_DIR, 'cafes');
}

function uploadedFiles() {
  const directory = uploadedDirectory();
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory).filter(function (name) {
    return name !== '.gitkeep';
  });
}

function fileFromUploadPath(imagePath) {
  return path.join(uploadedDirectory(), path.basename(imagePath));
}

function validCafeFields(overrides) {
  return Object.assign(
    {
      name: 'کافه آزمون',
      short_description: 'توضیح کوتاه آزمایشی',
      description: 'توضیحات کامل کافه آزمون برای بررسی قابلیت مدیریت محتوا در CafeHub.',
      address: 'تهران، خیابان آزمایش، پلاک ۱',
      rating: '4.2',
      hours: 'هر روز، از ۸ صبح تا ۱۰ شب',
      special: 'قهوه ویژه خانه',
      is_active: '1',
    },
    overrides || {}
  );
}

function submitCafe(agent, url, fields, file) {
  let req = agent.post(url);
  Object.keys(fields).forEach(function (key) {
    req = req.field(key, fields[key]);
  });
  if (file) {
    req = req.attach('image', file.buffer, {
      filename: file.filename || 'cafe.png',
      contentType: file.contentType || 'image/png',
    });
  }
  return req;
}

const UPDATED_CONTENT = {
  hero_title: 'به کافه‌های ویژه خوش آمدید!',
  hero_title_highlight: 'ویژه',
  hero_subtitle: 'کشف کنید <script>alert("x")</script>',
  hero_button_text: 'شروع کاوش',
  cafes_title: 'کافه‌های برگزیده شهر',
  cafes_subtitle: 'بهترین انتخاب‌ها برای یک فنجان قهوه',
  about_eyebrow: 'درباره تست',
  about_title: 'روایت تازه‌ای از قهوه',
  about_text: 'این متن آزمایشی برای بخش درباره ما است و باید در سایت نمایش داده شود.',
  phone: '۰۲۱-۸۸۸۸۸۸۸۸',
  email: 'editor@cafehub.test',
  address: 'تهران، خیابان تست، پلاک ۹۹',
  social_instagram: 'https://instagram.com/cafehub_test',
  social_telegram: 'https://t.me/cafehub_test',
  social_store: '#cafes',
};

function contentForm(values) {
  return Object.assign({}, values);
}

function reloadFreshApp() {
  // Close the current database, forget every cached app module, then load the app again.
  db.close();
  const srcDirectory = path.join(PROJECT_ROOT, 'src');
  Object.keys(require.cache).forEach(function (moduleId) {
    if (moduleId.startsWith(srcDirectory)) delete require.cache[moduleId];
  });
  return require('../src/app');
}

test('CafeHub end-to-end: auth, CRUD, uploads, content management and persistence', async function (t) {
  let currentDb = db;

  try {
    /* ---------- Seed ---------- */
    await t.test('seeder creates the admin, three original cafes and initial content', async function () {
      const result = await seed();
      assert.equal(result.cafesInserted, 3);
      assert.equal(result.contentInserted, true);

      const admin = currentDb.prepare('SELECT * FROM admins').get();
      assert.equal(admin.username, ADMIN_USERNAME);
      assert.equal(admin.email, ADMIN_EMAIL);
      assert.notEqual(admin.password_hash, ADMIN_PASSWORD, 'password must not be stored in plain text');
      assert.match(admin.password_hash, /^\$2[aby]\$12\$/);
      assert.equal(await bcrypt.compare(ADMIN_PASSWORD, admin.password_hash), true);

      const cafes = currentDb.prepare('SELECT * FROM cafes ORDER BY id ASC').all();
      assert.equal(cafes.length, 3);
      assert.deepEqual(
        cafes.map(function (cafe) {
          return cafe.name;
        }),
        ['سونال', 'ریونا', 'میلانو']
      );
      assert.deepEqual(
        cafes.map(function (cafe) {
          return cafe.image_path;
        }),
        ['/assets/02-sonal-cafe.webp', '/assets/03-reyona-cafe.webp', '/assets/04-milano-cafe.webp']
      );
      cafes.forEach(function (cafe) {
        assert.equal(fs.existsSync(path.join(PROJECT_ROOT, cafe.image_path)), true);
      });

      const content = currentDb.prepare('SELECT * FROM site_content WHERE id = 1').get();
      assert.equal(content.hero_title, 'به دنیای کافه‌ها خوش آمدید!');
      assert.equal(content.about_title, 'انتخابی مطمئن برای عاشقان قهوه');
      assert.equal(content.phone, '021-12345678');
    });

    /* ---------- Public page ---------- */
    await t.test('public page renders all seeded content from the database', async function () {
      const response = await request(app).get('/').expect(200);
      const html = response.text;

      assert.match(html, /lang="fa" dir="rtl"/);
      assert.ok(html.includes('به دنیای <span class="hero__accent">کافه‌ها</span> خوش آمدید!'));
      assert.ok(html.includes('بهترین کافه‌های شهر را کشف کنید'));
      assert.ok(html.includes('مشاهده کافه‌ها'));
      assert.ok(html.includes('کافه‌های محبوب'));

      ['سونال', 'ریونا', 'میلانو'].forEach(function (name) {
        assert.ok(html.includes(name), 'missing seeded cafe: ' + name);
      });
      ['4.6', '4.8', '4.7'].forEach(function (rating) {
        assert.ok(html.includes(rating), 'missing seeded rating: ' + rating);
      });
      assert.ok(html.includes('/assets/02-sonal-cafe.webp'));
      assert.ok(html.includes('/assets/03-reyona-cafe.webp'));
      assert.ok(html.includes('/assets/04-milano-cafe.webp'));
      assert.ok(html.includes('data-description="کافه‌ای مدرن با منوی متنوع؛'));

      assert.ok(html.includes('انتخابی مطمئن برای عاشقان قهوه'));
      assert.ok(html.includes('ما در کافه هاب، بهترین کافه‌های شهر'));
      assert.ok(html.includes('تهران، خیابان آزادی، پلاک ۱۲۳'));
      assert.ok(html.includes('tel:02112345678'));
      assert.ok(html.includes('mailto:hello@cafehub.ir'));
      assert.ok(html.includes('href="https://www.instagram.com/"'));

      const views = currentDb.prepare("SELECT value FROM site_stats WHERE key = 'page_views'").get().value;
      assert.ok(views >= 1, 'page view counter should increase');
    });

    /* ---------- Unauthorized access ---------- */
    await t.test('unauthenticated visitors cannot access admin pages or modify data', async function () {
      for (const url of ['/admin', '/admin/cafes', '/admin/cafes/1', '/admin/cafes/new', '/admin/cafes/1/edit', '/admin/content']) {
        const response = await request(app).get(url);
        assert.equal(response.status, 302, url + ' should redirect');
        assert.equal(response.headers.location, '/admin/login');
      }

      await request(app).get('/admin/login').expect(200);

      const cafeCountBefore = currentDb.prepare('SELECT COUNT(*) AS count FROM cafes').get().count;
      const contentBefore = currentDb.prepare('SELECT hero_title FROM site_content WHERE id = 1').get();

      await submitCafe(request(app), '/admin/cafes', validCafeFields(), {
        buffer: PNG_BUFFER,
        filename: 'anonymous.png',
      }).expect(401);

      await request(app)
        .post('/admin/cafes/1')
        .field('name', 'هک‌شده')
        .field('description', 'تغییر غیرمجاز توضیحات')
        .field('address', 'آدرس غیرمجاز')
        .field('rating', '1')
        .field('is_active', '0')
        .expect(401);

      await request(app).post('/admin/cafes/1/delete').expect(401);
      await request(app).post('/admin/content').field('hero_title', 'غیرمجاز').expect(401);

      assert.equal(currentDb.prepare('SELECT COUNT(*) AS count FROM cafes').get().count, cafeCountBefore);
      assert.equal(currentDb.prepare('SELECT name FROM cafes WHERE id = 1').get().name, 'سونال');
      assert.equal(currentDb.prepare('SELECT hero_title FROM site_content WHERE id = 1').get().hero_title, contentBefore.hero_title);
      assert.equal(uploadedFiles().length, 0, 'unauthenticated uploads must not be stored');
    });

    /* ---------- Login / logout ---------- */
    const agent = request.agent(app);

    await t.test('login rejects wrong credentials, accepts username or email, and logout ends the session', async function () {
      const wrong = await agent
        .post('/admin/login')
        .type('form')
        .send({ identifier: ADMIN_USERNAME, password: 'wrong-password' });
      assert.equal(wrong.status, 401);
      assert.ok(wrong.text.includes('نام کاربری/ایمیل یا رمز عبور نادرست است.'));

      await agent.get('/admin').expect(302).expect('Location', '/admin/login');

      // Login with email (case-insensitive) on a separate session.
      const emailAgent = request.agent(app);
      await emailAgent
        .post('/admin/login')
        .type('form')
        .send({ identifier: ADMIN_EMAIL.toUpperCase(), password: ADMIN_PASSWORD })
        .expect(302)
        .expect('Location', '/admin');
      await emailAgent.get('/admin').expect(200);

      // Logout destroys that session.
      await emailAgent.post('/admin/logout').expect(302).expect('Location', '/admin/login');
      await emailAgent.get('/admin').expect(302).expect('Location', '/admin/login');
      await emailAgent.post('/admin/content').field('hero_title', 'بعد از خروج').expect(401);

      // Login with username on the main test agent.
      await agent
        .post('/admin/login')
        .type('form')
        .send({ identifier: ADMIN_USERNAME, password: ADMIN_PASSWORD })
        .expect(302)
        .expect('Location', '/admin');

      const dashboard = await agent.get('/admin').expect(200);
      assert.ok(dashboard.text.includes('داشبورد'));
      assert.ok(dashboard.text.includes('کل کافه‌ها'));
      assert.ok(dashboard.text.includes('کافه‌های فعال'));
      assert.ok(dashboard.text.includes('کافه‌های غیرفعال'));
      assert.ok(dashboard.text.includes('بازدید صفحه اصلی'));
      assert.ok(dashboard.text.includes('سونال'));
      assert.ok(dashboard.text.includes('testadmin'));
    });

    await t.test('cross-site state-changing requests are rejected', async function () {
      const response = await agent
        .post('/admin/cafes/1/delete')
        .set('Origin', 'https://evil.example');
      assert.equal(response.status, 403);
      assert.ok(currentDb.prepare('SELECT id FROM cafes WHERE id = 1').get());
    });

    await t.test('same-origin browser form submissions are accepted while cross-site and untrusted null origins are rejected', async function () {
      // Real browsers send Origin/Referer with form POSTs; matching the request host must be accepted.
      const browserAgent = request.agent(app);
      const validBody = { identifier: ADMIN_USERNAME, password: ADMIN_PASSWORD };

      await browserAgent
        .post('/admin/login')
        .set('Host', 'localhost:3000')
        .set('Origin', 'http://localhost:3000')
        .set('Referer', 'http://localhost:3000/admin/login')
        .type('form')
        .send(validBody)
        .expect(302)
        .expect('Location', '/admin');

      // Some browsers serialize Origin as "null" when referrers are hidden; same-origin Fetch Metadata is accepted.
      const nullOriginAgent = request.agent(app);
      await nullOriginAgent
        .post('/admin/login')
        .set('Origin', 'null')
        .set('Sec-Fetch-Site', 'same-origin')
        .type('form')
        .send(validBody)
        .expect(302)
        .expect('Location', '/admin');

      // A null origin without same-origin Fetch Metadata is rejected.
      await request(app)
        .post('/admin/login')
        .set('Origin', 'null')
        .set('Sec-Fetch-Site', 'cross-site')
        .type('form')
        .send(validBody)
        .expect(403);

      // A malformed Origin is rejected rather than crashing.
      await request(app)
        .post('/admin/login')
        .set('Origin', 'not a url')
        .type('form')
        .send(validBody)
        .expect(403);
    });

    /* ---------- Create ---------- */
    let createdCafeId;
    let firstImagePath;

    await t.test('creating a cafe with an uploaded image persists data and appears on the public site', async function () {
      const response = await submitCafe(agent, '/admin/cafes', validCafeFields(), {
        buffer: PNG_BUFFER,
        filename: 'my cafe photo.png',
      });
      assert.equal(response.status, 302);
      assert.match(response.headers.location, /^\/admin\/cafes\/\d+$/);
      createdCafeId = Number(response.headers.location.split('/').pop());

      const cafe = currentDb.prepare('SELECT * FROM cafes WHERE id = ?').get(createdCafeId);
      assert.ok(cafe, 'created cafe must exist');
      assert.equal(cafe.name, 'کافه آزمون');
      assert.equal(cafe.short_description, 'توضیح کوتاه آزمایشی');
      assert.equal(cafe.address, 'تهران، خیابان آزمایش، پلاک ۱');
      assert.equal(cafe.rating, 4.2);
      assert.equal(cafe.is_active, 1);
      assert.match(cafe.image_path, /^\/uploads\/cafes\/[A-Za-z0-9._-]+\.png$/);
      assert.ok(!cafe.image_path.includes('my cafe photo'), 'original filename must not be used');

      const savedFile = fileFromUploadPath(cafe.image_path);
      assert.equal(fs.existsSync(savedFile), true);
      assert.deepEqual(fs.readFileSync(savedFile), PNG_BUFFER);
      assert.deepEqual(uploadedFiles(), [path.basename(savedFile)]);

      firstImagePath = cafe.image_path;

      const publicPage = await request(app).get('/').expect(200);
      assert.ok(publicPage.text.includes('کافه آزمون'));
      assert.ok(publicPage.text.includes('توضیح کوتاه آزمایشی'));
      assert.ok(publicPage.text.includes('data-description="توضیحات کامل کافه آزمون'));
      assert.ok(publicPage.text.includes('data-rating="4.2"'));
      assert.ok(publicPage.text.includes('src="' + cafe.image_path + '"'));
      assert.ok(publicPage.text.includes('>4.2<'));

      const detailPage = await agent.get('/admin/cafes/' + createdCafeId).expect(200);
      assert.ok(detailPage.text.includes('کافه آزمون'));
      assert.ok(detailPage.text.includes('قهوه ویژه خانه'));

      const dashboard = await agent.get('/admin').expect(200);
      assert.ok(dashboard.text.includes('کافه آزمون'));

      // Uploaded image is served publicly.
      const imageResponse = await request(app).get(cafe.image_path).expect(200);
      assert.match(imageResponse.headers['content-type'], /image\/png/);
    });

    /* ---------- Validation ---------- */
    await t.test('invalid cafe data, missing images, fake images and oversized images are rejected', async function () {
      const countBefore = currentDb.prepare('SELECT COUNT(*) AS count FROM cafes').get().count;
      const filesBefore = uploadedFiles().slice();

      // Invalid text fields.
      const badFields = await submitCafe(
        agent,
        '/admin/cafes',
        validCafeFields({ name: '', rating: '9', is_active: '2', description: '' }),
        { buffer: PNG_BUFFER, filename: 'ignored.png' }
      );
      assert.equal(badFields.status, 422);
      assert.ok(badFields.text.includes('نام کافه را وارد کنید.'));
      assert.ok(badFields.text.includes('امتیاز باید بین ۰ تا ۵ باشد.'));
      assert.ok(badFields.text.includes('توضیحات کافه را وارد کنید.'));
      assert.ok(badFields.text.includes('وضعیت انتشار را انتخاب کنید.'));

      // Missing image on create.
      const noImage = await submitCafe(agent, '/admin/cafes', validCafeFields({ name: 'بدون تصویر' }));
      assert.equal(noImage.status, 422);
      assert.ok(noImage.text.includes('انتخاب تصویر کافه الزامی است.'));

      // A non-image file with an image extension / MIME type must be rejected by magic-byte check.
      const fakeImage = await submitCafe(agent, '/admin/cafes', validCafeFields({ name: 'تصویر جعلی' }), {
        buffer: FAKE_IMAGE_BUFFER,
        filename: 'fake.png',
        contentType: 'image/png',
      });
      assert.equal(fakeImage.status, 422);
      assert.ok(fakeImage.text.includes('فایل انتخاب‌شده تصویر معتبر نیست.'));

      // File larger than 2 MB.
      const tooLarge = await submitCafe(agent, '/admin/cafes', validCafeFields({ name: 'تصویر بزرگ' }), {
        buffer: TOO_LARGE_BUFFER,
        filename: 'large.png',
        contentType: 'image/png',
      });
      assert.equal(tooLarge.status, 422);
      assert.ok(tooLarge.text.includes('حجم تصویر نباید بیشتر از ۲ مگابایت باشد.'));

      assert.equal(currentDb.prepare('SELECT COUNT(*) AS count FROM cafes').get().count, countBefore);
      assert.deepEqual(uploadedFiles(), filesBefore, 'rejected uploads must not leave files behind');
    });

    /* ---------- Update ---------- */
    await t.test('editing a cafe updates data, can hide/show it, and keeps the image unless replaced', async function () {
      const before = currentDb.prepare('SELECT * FROM cafes WHERE id = ?').get(createdCafeId);

      // Edit text fields and set inactive, without sending a new image.
      const updatedFields = {
        name: 'کافه آزمون ویرایش‌شده',
        short_description: 'توضیح کوتاه تازه',
        description: 'توضیحات کامل تازه برای کافه آزمون پس از ویرایش.',
        address: 'تهران، خیابان تازه، پلاک ۲۲',
        rating: '4.9',
        hours: 'هر روز ۹ تا ۲۳',
        special: 'لاته ویژه',
        is_active: '0',
      };
      const updateResponse = await submitCafe(agent, '/admin/cafes/' + createdCafeId, updatedFields);
      assert.equal(updateResponse.status, 302);
      assert.equal(updateResponse.headers.location, '/admin/cafes/' + createdCafeId);

      const afterText = currentDb.prepare('SELECT * FROM cafes WHERE id = ?').get(createdCafeId);
      assert.equal(afterText.name, 'کافه آزمون ویرایش‌شده');
      assert.equal(afterText.description, updatedFields.description);
      assert.equal(afterText.rating, 4.9);
      assert.equal(afterText.is_active, 0);
      assert.equal(afterText.image_path, before.image_path, 'image path must be kept when no new image is sent');
      assert.equal(fs.existsSync(fileFromUploadPath(before.image_path)), true);
      assert.equal(fs.readFileSync(fileFromUploadPath(before.image_path)).equals(PNG_BUFFER), true);

      // Inactive cafes disappear from the public page.
      let publicPage = await request(app).get('/').expect(200);
      assert.ok(!publicPage.text.includes('کافه آزمون ویرایش‌شده'));
      assert.ok(!publicPage.text.includes('توضیح کوتاه تازه'));

      const adminList = await agent.get('/admin/cafes').expect(200);
      assert.ok(adminList.text.includes('کافه آزمون ویرایش‌شده'));
      assert.ok(adminList.text.includes('غیرفعال'));

      // Activate again and verify the public page reflects the edits.
      const activateResponse = await submitCafe(
        agent,
        '/admin/cafes/' + createdCafeId,
        Object.assign({}, updatedFields, { is_active: '1' })
      );
      assert.equal(activateResponse.status, 302);

      publicPage = await request(app).get('/').expect(200);
      assert.ok(publicPage.text.includes('کافه آزمون ویرایش‌شده'));
      assert.ok(publicPage.text.includes('توضیح کوتاه تازه'));
      assert.ok(publicPage.text.includes('data-rating="4.9"'));

      // Replacing the image removes the old uploaded file after a successful update.
      const replacementBuffer = Buffer.concat([PNG_BUFFER, Buffer.from('replacement')]);
      const replaceResponse = await submitCafe(
        agent,
        '/admin/cafes/' + createdCafeId,
        Object.assign({}, updatedFields, { is_active: '1' }),
        { buffer: replacementBuffer, filename: 'new.png', contentType: 'image/png' }
      );
      assert.equal(replaceResponse.status, 302);

      const afterImage = currentDb.prepare('SELECT * FROM cafes WHERE id = ?').get(createdCafeId);
      assert.notEqual(afterImage.image_path, before.image_path);
      assert.match(afterImage.image_path, /^\/uploads\/cafes\/.+\.png$/);
      assert.equal(fs.existsSync(fileFromUploadPath(before.image_path)), false, 'old uploaded image must be deleted');
      assert.deepEqual(fs.readFileSync(fileFromUploadPath(afterImage.image_path)), replacementBuffer);
      assert.deepEqual(uploadedFiles(), [path.basename(afterImage.image_path)]);

      // An invalid replacement image is rejected and does not touch the current image.
      const badReplacement = await submitCafe(
        agent,
        '/admin/cafes/' + createdCafeId,
        Object.assign({}, updatedFields, { name: 'نباید ذخیره شود' }),
        { buffer: FAKE_IMAGE_BUFFER, filename: 'bad.png', contentType: 'image/png' }
      );
      assert.equal(badReplacement.status, 422);
      assert.ok(badReplacement.text.includes('فایل انتخاب‌شده تصویر معتبر نیست.'));
      const afterBadReplacement = currentDb.prepare('SELECT * FROM cafes WHERE id = ?').get(createdCafeId);
      assert.equal(afterBadReplacement.name, 'کافه آزمون ویرایش‌شده');
      assert.equal(afterBadReplacement.image_path, afterImage.image_path);
      assert.equal(fs.existsSync(fileFromUploadPath(afterImage.image_path)), true);

      // Unknown cafe IDs return 404.
      await agent.get('/admin/cafes/999999').expect(404);
      await agent.get('/admin/cafes/not-an-id/edit').expect(404);
    });

    /* ---------- Content management ---------- */
    await t.test('landing page content can be edited, is escaped safely, and invalid content is rejected', async function () {
      const before = currentDb.prepare('SELECT * FROM site_content WHERE id = 1').get();

      const updateResponse = await agent
        .post('/admin/content')
        .type('form')
        .send(contentForm(UPDATED_CONTENT));
      assert.equal(updateResponse.status, 302);
      assert.equal(updateResponse.headers.location, '/admin/content');

      const after = currentDb.prepare('SELECT * FROM site_content WHERE id = 1').get();
      assert.equal(after.hero_title, UPDATED_CONTENT.hero_title);
      assert.equal(after.hero_title_highlight, UPDATED_CONTENT.hero_title_highlight);
      assert.equal(after.hero_subtitle, UPDATED_CONTENT.hero_subtitle);
      assert.equal(after.hero_button_text, UPDATED_CONTENT.hero_button_text);
      assert.equal(after.cafes_title, UPDATED_CONTENT.cafes_title);
      assert.equal(after.cafes_subtitle, UPDATED_CONTENT.cafes_subtitle);
      assert.equal(after.about_eyebrow, UPDATED_CONTENT.about_eyebrow);
      assert.equal(after.about_title, UPDATED_CONTENT.about_title);
      assert.equal(after.about_text, UPDATED_CONTENT.about_text);
      assert.equal(after.address, UPDATED_CONTENT.address);
      assert.equal(after.email, UPDATED_CONTENT.email);
      assert.equal(after.phone, '021-88888888', 'Persian digits should be normalized for the phone link');
      assert.equal(after.social_instagram, UPDATED_CONTENT.social_instagram);
      assert.equal(after.social_telegram, UPDATED_CONTENT.social_telegram);
      assert.equal(after.social_store, UPDATED_CONTENT.social_store);

      const publicPage = await request(app).get('/').expect(200);
      const html = publicPage.text;
      assert.ok(html.includes('به کافه‌های <span class="hero__accent">ویژه</span> خوش آمدید!'));
      assert.ok(html.includes('شروع کاوش'));
      assert.ok(html.includes('کافه‌های برگزیده شهر'));
      assert.ok(html.includes('بهترین انتخاب‌ها برای یک فنجان قهوه'));
      assert.ok(html.includes('درباره تست'));
      assert.ok(html.includes('روایت تازه‌ای از قهوه'));
      assert.ok(html.includes('این متن آزمایشی برای بخش درباره ما است'));
      assert.ok(html.includes('تهران، خیابان تست، پلاک ۹۹'));
      assert.ok(html.includes('tel:02188888888'));
      assert.ok(html.includes('mailto:editor@cafehub.test'));
      assert.ok(html.includes('href="https://instagram.com/cafehub_test"'));
      assert.ok(html.includes('href="https://t.me/cafehub_test"'));
      assert.ok(html.includes('href="#cafes"'));
      assert.ok(
        html.includes('&lt;script&gt;alert(&#34;x&#34;)&lt;/script&gt;'),
        'dynamic text must be HTML-escaped'
      );
      assert.ok(!html.includes('<script>alert("x")</script>'));

      // The admin content form is pre-filled with the saved values.
      const adminContent = await agent.get('/admin/content').expect(200);
      assert.ok(adminContent.text.includes('کافه‌های برگزیده شهر'));
      assert.ok(adminContent.text.includes('editor@cafehub.test'));

      // Invalid content must not be saved.
      const invalidPayload = Object.assign({}, UPDATED_CONTENT, {
        hero_title: 'عنوان معتبر آزمایشی',
        hero_title_highlight: 'ناموجود',
        about_text: '',
        phone: 'abc',
        email: 'not-an-email',
        social_instagram: 'javascript:alert(1)',
        social_telegram: 'ftp://invalid.example',
        social_store: 'javascript:bad()',
      });
      const invalidResponse = await agent.post('/admin/content').type('form').send(invalidPayload);
      assert.equal(invalidResponse.status, 422);
      assert.ok(invalidResponse.text.includes('عبارت برجسته باید دقیقاً بخشی از عنوان اصلی باشد.'));
      assert.ok(invalidResponse.text.includes('متن بخش درباره ما را وارد کنید.'));
      assert.ok(invalidResponse.text.includes('شماره تماس معتبر نیست.'));
      assert.ok(invalidResponse.text.includes('فرمت ایمیل معتبر نیست.'));
      assert.ok(invalidResponse.text.includes('لینک اینستاگرام باید یک آدرس کامل با http یا https باشد.'));
      assert.ok(invalidResponse.text.includes('لینک تلگرام باید یک آدرس کامل با http یا https باشد.'));
      assert.ok(invalidResponse.text.includes('لینک فروشگاه باید با http(s):// یا / یا # شروع شود.'));

      const unchanged = currentDb.prepare('SELECT * FROM site_content WHERE id = 1').get();
      assert.equal(unchanged.hero_title, UPDATED_CONTENT.hero_title);
      assert.equal(unchanged.hero_subtitle, UPDATED_CONTENT.hero_subtitle);
      assert.equal(unchanged.email, UPDATED_CONTENT.email);
      assert.equal(unchanged.updated_at, after.updated_at);
      assert.notEqual(before.hero_title, unchanged.hero_title);
    });

    /* ---------- Seeder idempotency ---------- */
    await t.test('re-running the seeder does not overwrite edited cafes or content', async function () {
      const countBefore = currentDb.prepare('SELECT COUNT(*) AS count FROM cafes').get().count;
      const contentBefore = currentDb.prepare('SELECT hero_title FROM site_content WHERE id = 1').get().hero_title;

      const result = await seed();
      assert.equal(result.cafesInserted, 0);
      assert.equal(result.contentInserted, false);
      assert.equal(currentDb.prepare('SELECT COUNT(*) AS count FROM cafes').get().count, countBefore);
      assert.equal(currentDb.prepare('SELECT hero_title FROM site_content WHERE id = 1').get().hero_title, contentBefore);
      assert.equal(currentDb.prepare('SELECT COUNT(*) AS count FROM admins').get().count, 1);
    });

    /* ---------- Delete ---------- */
    await t.test('deleting cafes removes database rows and uploaded files, but never seeded assets', async function () {
      const beforeDelete = currentDb.prepare('SELECT * FROM cafes WHERE id = ?').get(createdCafeId);

      await agent.post('/admin/cafes/' + createdCafeId + '/delete').expect(302).expect('Location', '/admin/cafes');

      assert.equal(currentDb.prepare('SELECT * FROM cafes WHERE id = ?').get(createdCafeId), undefined);
      assert.equal(fs.existsSync(fileFromUploadPath(beforeDelete.image_path)), false);
      assert.deepEqual(uploadedFiles(), []);

      let publicPage = await request(app).get('/').expect(200);
      assert.ok(!publicPage.text.includes('کافه آزمون ویرایش‌شده'));

      // Deleting a seeded cafe removes its database record but keeps the static /assets image.
      const seededCafe = currentDb.prepare('SELECT * FROM cafes WHERE name = ?').get('میلانو');
      const seededImageFile = path.join(PROJECT_ROOT, seededCafe.image_path);
      assert.equal(fs.existsSync(seededImageFile), true);

      await agent.post('/admin/cafes/' + seededCafe.id + '/delete').expect(302).expect('Location', '/admin/cafes');

      assert.equal(currentDb.prepare('SELECT * FROM cafes WHERE id = ?').get(seededCafe.id), undefined);
      assert.equal(fs.existsSync(seededImageFile), true, 'seeded asset image must not be deleted');
      assert.equal(fs.readFileSync(seededImageFile).length > 0, true);

      publicPage = await request(app).get('/').expect(200);
      assert.ok(!publicPage.text.includes('میلانو'));
      assert.ok(publicPage.text.includes('سونال'));
      assert.ok(publicPage.text.includes('ریونا'));

      await agent.post('/admin/cafes/999999/delete').expect(404);
    });

    /* ---------- Persistence across reload ---------- */
    await t.test('data persists after the application is reloaded from disk', async function () {
      // Reload a fresh Express app and fresh SQLite connection pointing to the same files.
      currentDb = null;
      const freshApp = reloadFreshApp();
      currentDb = require('../src/db');

      const freshAgent = request.agent(freshApp);

      // Existing session cookies are not valid in the new in-memory session store; login is required again.
      await request(freshApp).get('/admin').expect(302).expect('Location', '/admin/login');

      await freshAgent
        .post('/admin/login')
        .type('form')
        .send({ identifier: ADMIN_USERNAME, password: ADMIN_PASSWORD })
        .expect(302)
        .expect('Location', '/admin');
      await freshAgent.get('/admin').expect(200);

      const publicPage = await request(freshApp).get('/').expect(200);
      const html = publicPage.text;
      assert.ok(html.includes('به کافه‌های <span class="hero__accent">ویژه</span> خوش آمدید!'));
      assert.ok(html.includes('شروع کاوش'));
      assert.ok(html.includes('کافه‌های برگزیده شهر'));
      assert.ok(html.includes('editor@cafehub.test'));
      assert.ok(html.includes('tel:02188888888'));
      assert.ok(html.includes('سونال'));
      assert.ok(html.includes('ریونا'));
      assert.ok(!html.includes('میلانو'));
      assert.ok(!html.includes('کافه آزمون ویرایش‌شده'));

      assert.equal(currentDb.prepare('SELECT COUNT(*) AS count FROM cafes').get().count, 2);
      assert.equal(currentDb.prepare('SELECT COUNT(*) AS count FROM admins').get().count, 1);
      const content = currentDb.prepare('SELECT * FROM site_content WHERE id = 1').get();
      assert.equal(content.hero_title, UPDATED_CONTENT.hero_title);
      assert.equal(content.email, UPDATED_CONTENT.email);
    });
  } finally {
    if (currentDb) {
      try {
        currentDb.close();
      } catch (error) {
        // Already closed.
      }
    }
    fs.rmSync(TEMP_ROOT, { recursive: true, force: true });
  }
});

test('social store links accept safe http(s), internal paths and anchors, but reject unsafe schemes', function () {
  const { validateContent } = require('../src/lib/validation');

  ['https://shop.example.com/store', 'http://shop.example.com', '/shop', '#home', ''].forEach(function (value) {
    const { errors } = validateContent({ social_store: value });
    assert.equal(errors.social_store, undefined, 'expected to accept: ' + value);
  });

  ['//evil.example', 'javascript:alert(1)', 'data:text/html,hi', 'ftp://example.com', 'shop'].forEach(function (value) {
    const { errors } = validateContent({ social_store: value });
    assert.equal(
      errors.social_store,
      'لینک فروشگاه باید با http(s):// یا / یا # شروع شود.',
      'expected to reject: ' + value
    );
  });
});
