const express = require('express');
const db = require('../db');
const { validateCafe } = require('../lib/validation');
const {
  handleImageUpload,
  detectImageExtension,
  saveUploadedImage,
  deleteUploadedImage,
  INVALID_IMAGE_MESSAGE,
  UPLOAD_FAILED_MESSAGE,
} = require('../lib/upload');

const router = express.Router();

const LIST_COLUMNS = 'id, name, image_path, image_alt, rating, is_active, updated_at';
const BLANK_CAFE = {
  name: '',
  short_description: '',
  description: '',
  address: '',
  rating: '',
  hours: '',
  special: '',
  is_active: '1',
};

function parseCafeId(rawId) {
  const text = String(rawId || '');
  if (!/^[1-9]\d*$/.test(text)) return null;
  const id = Number(text);
  return Number.isSafeInteger(id) ? id : null;
}

function findCafe(id) {
  return db.prepare('SELECT * FROM cafes WHERE id = ?').get(id);
}

function renderCafeNotFound(res) {
  return res.status(404).render('error', {
    status: 404,
    message: 'کافه مورد نظر پیدا نشد. ممکن است حذف شده باشد.',
  });
}

function renderNewForm(res, status, values, errors) {
  return res.status(status).render('admin/cafes/new', {
    pageTitle: 'افزودن کافه',
    activeNav: 'cafe-new',
    values,
    errors,
    submitLabel: 'افزودن کافه',
    formAction: '/admin/cafes',
    cancelUrl: '/admin/cafes',
    currentImage: null,
  });
}

function renderEditForm(res, status, cafe, values, errors) {
  return res.status(status).render('admin/cafes/edit', {
    pageTitle: 'ویرایش ' + cafe.name,
    activeNav: 'cafes',
    cafe,
    values,
    errors,
    submitLabel: 'ذخیره تغییرات',
    formAction: '/admin/cafes/' + cafe.id,
    cancelUrl: '/admin/cafes/' + cafe.id,
    currentImage: cafe.image_path,
  });
}

/* ---------- Read: list all cafes ---------- */
router.get('/', function (req, res) {
  const cafes = db.prepare('SELECT ' + LIST_COLUMNS + ' FROM cafes ORDER BY id ASC').all();
  const activeCount = cafes.filter(function (cafe) {
    return cafe.is_active === 1;
  }).length;

  res.render('admin/cafes/index', {
    pageTitle: 'مدیریت کافه‌ها',
    activeNav: 'cafes',
    cafes,
    activeCount,
    inactiveCount: cafes.length - activeCount,
  });
});

/* ---------- Create ---------- */
router.get('/new', function (req, res) {
  return renderNewForm(res, 200, { ...BLANK_CAFE }, {});
});

router.post('/', handleImageUpload, async function (req, res) {
  const { values, errors } = validateCafe(req.body);

  if (req.uploadError) {
    errors.image = req.uploadError;
  } else if (!req.file) {
    errors.image = 'انتخاب تصویر کافه الزامی است.';
  } else if (!detectImageExtension(req.file.buffer)) {
    errors.image = INVALID_IMAGE_MESSAGE;
  }

  if (Object.keys(errors).length > 0) {
    return renderNewForm(res, 422, values, errors);
  }

  let imagePath;
  try {
    imagePath = await saveUploadedImage(req.file.buffer);
  } catch (error) {
    console.error('Saving uploaded image failed:', error.message);
    errors.image = UPLOAD_FAILED_MESSAGE;
    return renderNewForm(res, 422, values, errors);
  }

  const now = new Date().toISOString();
  let result;

  try {
    result = db
      .prepare(
        `INSERT INTO cafes (
          name, short_description, description, image_path, image_alt, address,
          rating, hours, special, is_active, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        values.name,
        values.short_description,
        values.description,
        imagePath,
        'تصویر کافه ' + values.name,
        values.address,
        Number(values.rating),
        values.hours,
        values.special,
        Number(values.is_active),
        now,
        now
      );
  } catch (error) {
    // Do not leave an orphan image behind if the database insert failed.
    await deleteUploadedImage(imagePath);
    throw error;
  }

  req.session.flash = {
    type: 'success',
    message: 'کافه «' + values.name + '» با موفقیت اضافه شد.',
  };
  res.redirect('/admin/cafes/' + result.lastInsertRowid);
});

/* ---------- Read: single cafe ---------- */
router.get('/:id', function (req, res) {
  const id = parseCafeId(req.params.id);
  if (!id) return renderCafeNotFound(res);

  const cafe = findCafe(id);
  if (!cafe) return renderCafeNotFound(res);

  res.render('admin/cafes/show', {
    pageTitle: cafe.name,
    activeNav: 'cafes',
    cafe,
  });
});

/* ---------- Update ---------- */
router.get('/:id/edit', function (req, res) {
  const id = parseCafeId(req.params.id);
  if (!id) return renderCafeNotFound(res);

  const cafe = findCafe(id);
  if (!cafe) return renderCafeNotFound(res);

  return renderEditForm(res, 200, cafe, { ...cafe }, {});
});

router.post('/:id', handleImageUpload, async function (req, res) {
  const id = parseCafeId(req.params.id);
  if (!id) return renderCafeNotFound(res);

  const existing = findCafe(id);
  if (!existing) return renderCafeNotFound(res);

  const { values, errors } = validateCafe(req.body);

  if (req.uploadError) {
    errors.image = req.uploadError;
  } else if (req.file && !detectImageExtension(req.file.buffer)) {
    errors.image = INVALID_IMAGE_MESSAGE;
  }

  if (Object.keys(errors).length > 0) {
    return renderEditForm(res, 422, existing, values, errors);
  }

  let newImagePath = null;
  if (req.file) {
    try {
      newImagePath = await saveUploadedImage(req.file.buffer);
    } catch (error) {
      console.error('Saving uploaded image failed:', error.message);
      errors.image = UPLOAD_FAILED_MESSAGE;
      return renderEditForm(res, 422, existing, values, errors);
    }
  }

  const now = new Date().toISOString();

  try {
    if (newImagePath) {
      db.prepare(
        `UPDATE cafes SET
          name = ?, short_description = ?, description = ?, image_path = ?, image_alt = ?,
          address = ?, rating = ?, hours = ?, special = ?, is_active = ?, updated_at = ?
        WHERE id = ?`
      ).run(
        values.name,
        values.short_description,
        values.description,
        newImagePath,
        'تصویر کافه ' + values.name,
        values.address,
        Number(values.rating),
        values.hours,
        values.special,
        Number(values.is_active),
        now,
        id
      );
    } else {
      db.prepare(
        `UPDATE cafes SET
          name = ?, short_description = ?, description = ?, address = ?, rating = ?,
          hours = ?, special = ?, is_active = ?, updated_at = ?
        WHERE id = ?`
      ).run(
        values.name,
        values.short_description,
        values.description,
        values.address,
        Number(values.rating),
        values.hours,
        values.special,
        Number(values.is_active),
        now,
        id
      );
    }
  } catch (error) {
    if (newImagePath) await deleteUploadedImage(newImagePath);
    throw error;
  }

  // Old uploaded images are removed only after the database update succeeds.
  // Seeded images under /assets are never deleted.
  if (newImagePath && existing.image_path !== newImagePath) {
    await deleteUploadedImage(existing.image_path);
  }

  req.session.flash = {
    type: 'success',
    message: 'تغییرات کافه «' + values.name + '» با موفقیت ذخیره شد.',
  };
  res.redirect('/admin/cafes/' + id);
});

/* ---------- Delete ---------- */
router.post('/:id/delete', async function (req, res) {
  const id = parseCafeId(req.params.id);
  if (!id) return renderCafeNotFound(res);

  const existing = findCafe(id);
  if (!existing) return renderCafeNotFound(res);

  db.prepare('DELETE FROM cafes WHERE id = ?').run(id);
  await deleteUploadedImage(existing.image_path);

  req.session.flash = {
    type: 'success',
    message: 'کافه «' + existing.name + '» با موفقیت حذف شد.',
  };
  res.redirect('/admin/cafes');
});

module.exports = router;
