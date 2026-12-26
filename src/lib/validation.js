const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/** Convert Persian/Arabic digits to Latin digits. */
function normalizeDigits(value) {
  return String(value == null ? '' : value).replace(/[۰-۹٠-٩]/g, function (char) {
    const persianIndex = PERSIAN_DIGITS.indexOf(char);
    return String(persianIndex !== -1 ? persianIndex : ARABIC_DIGITS.indexOf(char));
  });
}

function readText(body, key) {
  const value = body ? body[key] : '';
  return typeof value === 'string' ? value.trim() : '';
}

function charLength(value) {
  return Array.from(value).length;
}

const CONTENT_FIELDS = [
  'hero_title',
  'hero_title_highlight',
  'hero_subtitle',
  'hero_button_text',
  'cafes_title',
  'cafes_subtitle',
  'about_eyebrow',
  'about_title',
  'about_text',
  'phone',
  'email',
  'address',
  'social_instagram',
  'social_telegram',
  'social_store',
];

const CONTENT_RULES = [
  { key: 'hero_title', label: 'عنوان اصلی', required: true, min: 2, max: 120 },
  { key: 'hero_title_highlight', label: 'عبارت برجسته', required: false, min: 0, max: 60 },
  { key: 'hero_subtitle', label: 'زیرعنوان', required: true, min: 2, max: 300 },
  { key: 'hero_button_text', label: 'متن دکمه', required: true, min: 2, max: 60 },
  { key: 'cafes_title', label: 'عنوان بخش کافه‌ها', required: true, min: 2, max: 100 },
  { key: 'cafes_subtitle', label: 'زیرعنوان بخش کافه‌ها', required: false, min: 0, max: 250 },
  { key: 'about_eyebrow', label: 'برچسب بالای عنوان', required: false, min: 0, max: 100 },
  { key: 'about_title', label: 'عنوان بخش درباره ما', required: true, min: 2, max: 150 },
  { key: 'about_text', label: 'متن بخش درباره ما', required: true, min: 5, max: 1500 },
  { key: 'phone', label: 'شماره تماس', required: false, min: 0, max: 30 },
  { key: 'email', label: 'ایمیل', required: false, min: 0, max: 120 },
  { key: 'address', label: 'آدرس', required: true, min: 3, max: 200 },
  { key: 'social_instagram', label: 'لینک اینستاگرام', required: false, min: 0, max: 300 },
  { key: 'social_telegram', label: 'لینک تلگرام', required: false, min: 0, max: 300 },
  { key: 'social_store', label: 'لینک فروشگاه', required: false, min: 0, max: 300 },
];

function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch (error) {
    return false;
  }
}

function isStoreLink(value) {
  // Anchor (#home), single-slash internal path (/shop) or a full http(s) URL.
  // Protocol-relative links (//host) are intentionally rejected.
  return isHttpUrl(value) || /^#[A-Za-z0-9_-]+$/.test(value) || /^\/(?!\/)[^\s]*$/.test(value);
}

/** Validate cafe form data. Returns trimmed/normalized values and an errors map. */
function validateCafe(body) {
  const values = {
    name: readText(body, 'name'),
    short_description: readText(body, 'short_description'),
    description: readText(body, 'description'),
    address: readText(body, 'address'),
    rating: normalizeDigits(readText(body, 'rating')).replace(/[٫,]/g, '.').trim(),
    hours: readText(body, 'hours'),
    special: readText(body, 'special'),
    is_active: readText(body, 'is_active'),
  };

  const errors = {};

  if (!values.name) {
    errors.name = 'نام کافه را وارد کنید.';
  } else if (charLength(values.name) < 2 || charLength(values.name) > 80) {
    errors.name = 'نام کافه باید بین ۲ تا ۸۰ نویسه باشد.';
  }

  if (values.short_description && charLength(values.short_description) > 180) {
    errors.short_description = 'توضیح کوتاه نباید بیشتر از ۱۸۰ نویسه باشد.';
  }

  if (!values.description) {
    errors.description = 'توضیحات کافه را وارد کنید.';
  } else if (charLength(values.description) < 5 || charLength(values.description) > 2000) {
    errors.description = 'توضیحات کافه باید بین ۵ تا ۲۰۰۰ نویسه باشد.';
  }

  if (!values.address) {
    errors.address = 'آدرس کافه را وارد کنید.';
  } else if (charLength(values.address) < 3 || charLength(values.address) > 200) {
    errors.address = 'آدرس کافه باید بین ۳ تا ۲۰۰ نویسه باشد.';
  }

  if (!values.rating) {
    errors.rating = 'امتیاز کافه را وارد کنید.';
  } else if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(values.rating)) {
    errors.rating = 'امتیاز باید یک عدد بین ۰ تا ۵ باشد.';
  } else {
    const numericRating = Number(values.rating);
    if (!Number.isFinite(numericRating) || numericRating < 0 || numericRating > 5) {
      errors.rating = 'امتیاز باید بین ۰ تا ۵ باشد.';
    } else {
      values.rating = String(Math.round(numericRating * 10) / 10);
    }
  }

  if (charLength(values.hours) > 120) {
    errors.hours = 'ساعت کاری نباید بیشتر از ۱۲۰ نویسه باشد.';
  }

  if (charLength(values.special) > 160) {
    errors.special = 'پیشنهاد ویژه نباید بیشتر از ۱۶۰ نویسه باشد.';
  }

  if (values.is_active !== '0' && values.is_active !== '1') {
    errors.is_active = 'وضعیت انتشار را انتخاب کنید.';
  }

  return { values, errors };
}

/** Validate landing page content form data. */
function validateContent(body) {
  const values = {};
  const errors = {};

  CONTENT_FIELDS.forEach(function (field) {
    values[field] = readText(body, field);
  });

  // Normalize digits in the phone number, keeping spaces, dashes, parentheses and "+".
  values.phone = normalizeDigits(values.phone).trim();

  CONTENT_RULES.forEach(function (rule) {
    const value = values[rule.key];
    const length = charLength(value);

    if (rule.required && !value) {
      errors[rule.key] = rule.label + ' را وارد کنید.';
    } else if (value && length < rule.min) {
      errors[rule.key] = rule.label + ' باید حداقل ' + rule.min + ' نویسه باشد.';
    } else if (length > rule.max) {
      errors[rule.key] = rule.label + ' نباید بیشتر از ' + rule.max + ' نویسه باشد.';
    }
  });

  if (
    !errors.hero_title_highlight &&
    values.hero_title_highlight &&
    values.hero_title &&
    !values.hero_title.includes(values.hero_title_highlight)
  ) {
    errors.hero_title_highlight = 'عبارت برجسته باید دقیقاً بخشی از عنوان اصلی باشد.';
  }

  if (values.phone && !/^[0-9+\-\s()]{3,30}$/.test(values.phone)) {
    errors.phone = 'شماره تماس معتبر نیست. نمونه: ۰۲۱-۱۲۳۴۵۶۷۸';
  }

  if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(values.email)) {
    errors.email = 'فرمت ایمیل معتبر نیست.';
  }

  if (values.social_instagram && !isHttpUrl(values.social_instagram)) {
    errors.social_instagram = 'لینک اینستاگرام باید یک آدرس کامل با http یا https باشد.';
  }

  if (values.social_telegram && !isHttpUrl(values.social_telegram)) {
    errors.social_telegram = 'لینک تلگرام باید یک آدرس کامل با http یا https باشد.';
  }

  if (values.social_store && !isStoreLink(values.social_store)) {
    errors.social_store = 'لینک فروشگاه باید با http(s):// یا / یا # شروع شود.';
  }

  return { values, errors };
}

module.exports = {
  CONTENT_FIELDS,
  normalizeDigits,
  validateCafe,
  validateContent,
};
