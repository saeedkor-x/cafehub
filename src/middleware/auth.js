/** Allow only authenticated admins to reach admin pages and management endpoints. */
function requireAdmin(req, res, next) {
  if (req.session && req.session.admin) return next();

  if (req.method === 'GET') {
    return res.redirect('/admin/login');
  }

  return res.status(401).render('error', {
    status: 401,
    message: 'برای انجام این عملیات ابتدا باید وارد حساب مدیریت شوید.',
  });
}

module.exports = { requireAdmin };
