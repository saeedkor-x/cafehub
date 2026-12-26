const multer = require('multer');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('../config');

const MAX_UPLOAD_MB = Math.round(config.maxUploadBytes / (1024 * 1024));

const INVALID_IMAGE_MESSAGE =
  'فایل انتخاب‌شده تصویر معتبر نیست. فقط تصاویر JPG، PNG، WebP و GIF مجاز هستند.';
const TOO_LARGE_MESSAGE =
  'حجم تصویر نباید بیشتر از ' + MAX_UPLOAD_MB.toLocaleString('fa-IR') + ' مگابایت باشد.';
const UPLOAD_FAILED_MESSAGE = 'خطا در بارگذاری تصویر. لطفاً دوباره تلاش کنید.';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: config.maxUploadBytes,
    files: 1,
    fields: 40,
    fieldSize: 100 * 1024,
  },
});

/**
 * Multer middleware that converts upload errors into a readable message on `req.uploadError`
 * so routes can re-render the form with validation errors instead of crashing.
 */
function handleImageUpload(req, res, next) {
  upload.single('image')(req, res, function (error) {
    if (!error) return next();

    if (error instanceof multer.MulterError) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        req.uploadError = TOO_LARGE_MESSAGE;
      } else if (error.code === 'LIMIT_UNEXPECTED_FILE') {
        req.uploadError = 'فقط یک تصویر می‌توانید بارگذاری کنید.';
      } else if (error.code === 'LIMIT_FIELD_VALUE' || error.code === 'LIMIT_FIELD_COUNT') {
        req.uploadError = 'حجم یا تعداد اطلاعات ارسالی بیشتر از حد مجاز است.';
      } else {
        req.uploadError = UPLOAD_FAILED_MESSAGE;
      }
    } else {
      req.uploadError = UPLOAD_FAILED_MESSAGE;
    }

    next();
  });
}

/**
 * Detect the real image type from the file bytes instead of trusting the browser MIME type
 * or file extension. Returns a safe extension or null.
 */
function detectImageExtension(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return null;

  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }

  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'png';
  }

  if (buffer.length >= 6) {
    const gifHeader = buffer.subarray(0, 6).toString('ascii');
    if (gifHeader === 'GIF87a' || gifHeader === 'GIF89a') return 'gif';
  }

  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }

  return null;
}

/**
 * Validate the bytes, write the image with a random filename under uploads/cafes,
 * and return its public URL path. Never uses the user's original filename.
 */
async function saveUploadedImage(buffer) {
  const extension = detectImageExtension(buffer);
  if (!extension) throw new Error('INVALID_IMAGE');

  const directory = path.join(config.uploadDir, 'cafes');
  await fs.promises.mkdir(directory, { recursive: true });

  const filename = Date.now() + '-' + crypto.randomBytes(8).toString('hex') + '.' + extension;
  await fs.promises.writeFile(path.join(directory, filename), buffer, { flag: 'wx' });

  return '/uploads/cafes/' + filename;
}

/**
 * Convert a stored /uploads/cafes/<file> URL into an absolute path.
 * Returns null for anything else (including seeded /assets/... images), so those are never deleted.
 */
function resolveUploadedImagePath(imagePath) {
  const prefix = '/uploads/cafes/';
  if (typeof imagePath !== 'string' || !imagePath.startsWith(prefix)) return null;

  const filename = imagePath.slice(prefix.length);
  if (!filename || filename !== path.basename(filename) || filename === '.' || filename === '..') {
    return null;
  }

  const directory = path.resolve(config.uploadDir, 'cafes');
  const fullPath = path.resolve(directory, filename);
  if (path.dirname(fullPath) !== directory) return null;

  return fullPath;
}

/** Delete an uploaded image if it belongs to uploads/cafes. Missing files are ignored. */
async function deleteUploadedImage(imagePath) {
  const fullPath = resolveUploadedImagePath(imagePath);
  if (!fullPath) return;

  try {
    await fs.promises.unlink(fullPath);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.warn('Could not delete uploaded image:', imagePath, error.message);
    }
  }
}

module.exports = {
  MAX_UPLOAD_MB,
  INVALID_IMAGE_MESSAGE,
  UPLOAD_FAILED_MESSAGE,
  handleImageUpload,
  detectImageExtension,
  saveUploadedImage,
  deleteUploadedImage,
};
