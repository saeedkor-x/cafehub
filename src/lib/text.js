const { normalizeDigits } = require('./validation');

function truncateText(text, maxLength) {
  const characters = Array.from(String(text == null ? '' : text).replace(/\s+/g, ' ').trim());
  if (characters.length <= maxLength) return characters.join('');
  return characters.slice(0, maxLength - 1).join('').trimEnd() + '…';
}

function escapeHtml(value) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
    return map[char];
  });
}

/**
 * Escape the title and wrap the first occurrence of `highlight` in the gold accent span.
 * Returns safe HTML for the hero heading.
 */
function buildHighlightedTitle(title, highlight) {
  const rawTitle = String(title == null ? '' : title);
  const needle = String(highlight == null ? '' : highlight).trim();
  if (!needle) return escapeHtml(rawTitle);

  const index = rawTitle.indexOf(needle);
  if (index === -1) return escapeHtml(rawTitle);

  return (
    escapeHtml(rawTitle.slice(0, index)) +
    '<span class="hero__accent">' +
    escapeHtml(needle) +
    '</span>' +
    escapeHtml(rawTitle.slice(index + needle.length))
  );
}

function makeTelHref(phone) {
  const cleaned = normalizeDigits(phone).replace(/[^\d+]/g, '');
  return cleaned ? 'tel:' + cleaned : '';
}

function isExternalUrl(value) {
  return /^https?:\/\//i.test(String(value || ''));
}

module.exports = {
  truncateText,
  escapeHtml,
  buildHighlightedTitle,
  makeTelHref,
  isExternalUrl,
};
