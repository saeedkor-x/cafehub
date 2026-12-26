const bcrypt = require('bcryptjs');
const db = require('../src/db');
const config = require('../src/config');
const { CONTENT_FIELDS } = require('../src/lib/validation');

// Local development fallback only. In production all three values must come from the environment.
const DEV_DEFAULTS = {
  username: 'admin',
  email: 'admin@cafehub.local',
  password: 'CafeHub@2026',
};

const SEED_CAFES = [
  {
    name: 'سونال',
    short_description: 'کافه‌ای مدرن با منوی متنوع.',
    description:
      'کافه‌ای مدرن با منوی متنوع؛ جایی دنج برای دورهمی‌های دوستانه و نوشیدن یک قهوه تازه.',
    image_path: '/assets/02-sonal-cafe.webp',
    image_alt: 'نمای بیرونی کافه سونال با تابلوی نورانی',
    address: 'تهران، خیابان ولیعصر، پلاک ۲۴۰',
    rating: 4.6,
    hours: 'هر روز، از ۸ صبح تا ۱۲ شب',
    special: 'لاته ورد و کیک هویج خانگی',
    is_active: 1,
  },
  {
    name: 'ریونا',
    short_description: 'تجربه‌ای متفاوت در قلب شهر.',
    description:
      'تجربه‌ای متفاوت در قلب شهر؛ فضایی روشن و صمیمی با منوی صبحانه و قهوه‌های دست‌ساز.',
    image_path: '/assets/03-reyona-cafe.webp',
    image_alt: 'نمای بیرونی کافه ریونا در شب',
    address: 'تهران، خیابان فرشته، پلاک ۱۸',
    rating: 4.8,
    hours: 'هر روز، از ۹ صبح تا ۱۱ شب',
    special: 'کولد برو و چیزکیک توت‌فرنگی',
    is_active: 1,
  },
  {
    name: 'میلانو',
    short_description: 'یک کافه دنج با قهوه‌های خاص و فضای آرام.',
    description:
      'یک کافه دنج با قهوه‌های خاص و فضای آرام؛ مناسب برای مطالعه، کار یا یک گفت‌وگوی بی‌عجله.',
    image_path: '/assets/04-milano-cafe.webp',
    image_alt: 'فضای داخلی دنج کافه میلانو با نورپردازی گرم',
    address: 'تهران، خیابان کریم‌خان، پلاک ۷۵',
    rating: 4.7,
    hours: 'هر روز، از ۸ صبح تا ۱۱ شب',
    special: 'کاپوچینو و براونی شکلاتی',
    is_active: 1,
  },
];

const SEED_CONTENT = {
  hero_title: 'به دنیای کافه‌ها خوش آمدید!',
  hero_title_highlight: 'کافه‌ها',
  hero_subtitle: 'بهترین کافه‌های شهر را کشف کنید و لحظاتی خاص بسازید.',
  hero_button_text: 'مشاهده کافه‌ها',
  cafes_title: 'کافه‌های محبوب',
  cafes_subtitle: 'از بین بهترین کافه‌ها، انتخاب کنید',
  about_eyebrow: 'چرا کافه هاب؟',
  about_title: 'انتخابی مطمئن برای عاشقان قهوه',
  about_text:
    'ما در کافه هاب، بهترین کافه‌های شهر را برای شما گردآوری کرده‌ایم تا تجربه‌ای لذت‌بخش و فراموش‌نشدنی داشته باشید.',
  phone: '021-12345678',
  email: 'hello@cafehub.ir',
  address: 'تهران، خیابان آزادی، پلاک ۱۲۳',
  social_instagram: 'https://www.instagram.com/',
  social_telegram: 'https://telegram.org/',
  social_store: '#home',
};

function readAdminCredentials() {
  const isProduction = process.env.NODE_ENV === 'production';
  const username = (process.env.ADMIN_USERNAME || DEV_DEFAULTS.username).trim();
  const email = (process.env.ADMIN_EMAIL || DEV_DEFAULTS.email).trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || (isProduction ? '' : DEV_DEFAULTS.password);

  if (isProduction && (!process.env.ADMIN_USERNAME || !process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD)) {
    throw new Error(
      'In production, set ADMIN_USERNAME, ADMIN_EMAIL and ADMIN_PASSWORD in the environment before seeding.'
    );
  }

  if (!username || !email || !password) {
    throw new Error('Admin username, email and password must not be empty.');
  }

  if (password.length < 8) {
    throw new Error('ADMIN_PASSWORD must be at least 8 characters long.');
  }

  return {
    username,
    email,
    password,
    usingDevPassword: !process.env.ADMIN_PASSWORD && !isProduction,
  };
}

/**
 * Seed the database:
 * - creates (or updates) the single admin account from environment variables / dev defaults
 * - inserts the three original cafes only when the cafes table is empty
 * - inserts the original landing page content only when it does not exist yet
 * Safe to run multiple times without overwriting content edited in the admin panel.
 */
async function seed() {
  const adminInput = readAdminCredentials();
  const now = new Date().toISOString();

  const passwordHash = bcrypt.hashSync(adminInput.password, 12);
  const existingAdmin = db.prepare('SELECT id FROM admins ORDER BY id LIMIT 1').get();

  if (existingAdmin) {
    db.prepare('UPDATE admins SET username = ?, email = ?, password_hash = ? WHERE id = ?').run(
      adminInput.username,
      adminInput.email,
      passwordHash,
      existingAdmin.id
    );
  } else {
    db.prepare('INSERT INTO admins (username, email, password_hash, created_at) VALUES (?, ?, ?, ?)').run(
      adminInput.username,
      adminInput.email,
      passwordHash,
      now
    );
  }

  let cafesInserted = 0;
  const cafeCount = db.prepare('SELECT COUNT(*) AS count FROM cafes').get().count;
  if (cafeCount === 0) {
    const insertCafe = db.prepare(`
      INSERT INTO cafes (
        name, short_description, description, image_path, image_alt, address,
        rating, hours, special, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertCafes = db.transaction(function (cafes) {
      cafes.forEach(function (cafe) {
        insertCafe.run(
          cafe.name,
          cafe.short_description,
          cafe.description,
          cafe.image_path,
          cafe.image_alt,
          cafe.address,
          cafe.rating,
          cafe.hours,
          cafe.special,
          cafe.is_active,
          now,
          now
        );
      });
    });

    insertCafes(SEED_CAFES);
    cafesInserted = SEED_CAFES.length;
  }

  let contentInserted = false;
  const existingContent = db.prepare('SELECT id FROM site_content WHERE id = 1').get();
  if (!existingContent) {
    const columns = CONTENT_FIELDS.concat(['updated_at']);
    const placeholders = columns.map(function () {
      return '?';
    });
    const contentValues = CONTENT_FIELDS.map(function (field) {
      return SEED_CONTENT[field];
    }).concat([now]);

    db.prepare(
      'INSERT INTO site_content (' + columns.join(', ') + ') VALUES (' + placeholders.join(', ') + ')'
    ).run(...contentValues);
    contentInserted = true;
  }

  db.prepare("INSERT OR IGNORE INTO site_stats (key, value) VALUES ('page_views', 0)").run();

  return {
    databasePath: config.dbPath,
    admin: {
      username: adminInput.username,
      email: adminInput.email,
      usingDevPassword: adminInput.usingDevPassword,
    },
    cafesInserted,
    contentInserted,
  };
}

if (require.main === module) {
  seed()
    .then(function (result) {
      console.log('Database seeded successfully: ' + result.databasePath);
      console.log('Admin username: ' + result.admin.username);
      console.log('Admin email:    ' + result.admin.email);
      if (result.admin.usingDevPassword) {
        console.log('Admin password: ' + DEV_DEFAULTS.password + '  (local development default)');
      } else {
        console.log('Admin password: (value of ADMIN_PASSWORD from the environment / .env)');
      }
      console.log(
        result.cafesInserted > 0
          ? 'Inserted ' + result.cafesInserted + ' initial cafes.'
          : 'Cafes already exist; existing cafe data was kept.'
      );
      console.log(
        result.contentInserted
          ? 'Inserted initial landing page content.'
          : 'Landing page content already exists; existing content was kept.'
      );
      require('../src/db').close();
    })
    .catch(function (error) {
      console.error('Seeding failed:', error.message);
      process.exitCode = 1;
    });
}

module.exports = {
  DEV_DEFAULTS,
  SEED_CAFES,
  SEED_CONTENT,
  seed,
};
