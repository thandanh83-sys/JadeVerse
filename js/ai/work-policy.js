/**
 * @fileoverview Shared policy for surfacing works in discovery and recommendation flows.
 *
 * Unverified bibliographic records must not be recommended as established works.
 * Disputed attributions remain discoverable when their uncertainty is labelled.
 * Authorship status is not a substitute for bibliographic verification status.
 *
 * Triết lý: Tôn trọng sự thật, không phán xét sự đa nghĩa của lịch sử.
 */

/**
 * @readonly
 * @enum {string}
 */
export const AUTHORSHIP_STATUS = Object.freeze({
  VERIFIED: 'verified',
  DISPUTED: 'disputed',
  UNVERIFIED: 'unverified',
  ANONYMOUS: 'anonymous',
  CO_AUTHORED: 'co-authored',
  DRAFT: 'draft',
  REJECTED: 'rejected'
});

const ALLOWED_RECOMMENDATION_STATUSES = new Set([
  AUTHORSHIP_STATUS.VERIFIED,
  AUTHORSHIP_STATUS.DISPUTED,
  AUTHORSHIP_STATUS.ANONYMOUS,
  AUTHORSHIP_STATUS.CO_AUTHORED
]);

// Bibliographic verification is independent of authorship verification.
// Missing status is retained for older catalogue records, but an explicit
// non-verified status must not be presented as an established work.
const ALLOWED_BIBLIOGRAPHIC_STATUSES = new Set(['verified']);

/**
 * Normalize a status token without coercing arbitrary objects.
 * Missing status is treated as a legacy record for backwards compatibility.
 *
 * @param {unknown} status
 * @returns {string}
 * @private
 */
function normalizeStatus(status) {
  return typeof status === 'string' ? status.trim().toLowerCase() : '';
}

function hasExplicitBibliographicStatus(work) {
  if (!work || typeof work !== 'object' || Array.isArray(work)) return false;
  if (typeof work.verificationStatusPresent === 'boolean') return work.verificationStatusPresent;
  return Object.prototype.hasOwnProperty.call(work, 'verificationStatus');
}

/**
 * @param {unknown} work
 * @returns {work is Record<string, unknown>}
 * @private
 */
function isValidWork(work) {
  if (!work || typeof work !== 'object' || Array.isArray(work)) return false;
  const id = work.id;
  if (typeof id === 'string') return id.trim().length > 0;
  return typeof id === 'number' && Number.isFinite(id);
}

/**
 * Determine whether a bibliographic record may enter discovery/recommendation
 * result sets that present it as an established work.
 *
 * Legacy records may omit status fields for backwards compatibility. Any
 * explicitly supplied blank, malformed or unknown status fails closed.
 *
 * @param {unknown} work
 * @returns {work is Record<string, unknown>}
 */
export function isRecommendationWork(work) {
  if (!isValidWork(work)) return false;

  if (Object.prototype.hasOwnProperty.call(work, 'authorshipStatus')) {
    const status = normalizeStatus(work.authorshipStatus);
    if (!status || !ALLOWED_RECOMMENDATION_STATUSES.has(status)) return false;
  }

  if (hasExplicitBibliographicStatus(work)) {
    const bibliographicStatus = normalizeStatus(work.verificationStatus);
    if (!bibliographicStatus || !ALLOWED_BIBLIOGRAPHIC_STATUSES.has(bibliographicStatus)) return false;
  }

  // Older catalogue records may omit these fields entirely. An explicitly
  // blank, malformed or unknown status is not equivalent to missing metadata.
  return true;
}

/**
 * Keep one source of truth for recommendation eligibility across all DataHub
 * discovery paths. The returned array preserves original record objects.
 *
 * @param {unknown} works
 * @returns {Array<Record<string, unknown>>}
 */
export function getRecommendationWorks(works) {
  return Array.isArray(works) ? works.filter(isRecommendationWork) : [];
}

/**
 * Convert author data into a stable display string.
 *
 * @param {unknown} value
 * @returns {string}
 * @private
 */
function formatAuthorList(value) {
  const values = Array.isArray(value) ? value : [value];
  return values
    .filter(item => typeof item === 'string' || typeof item === 'number')
    .map(item => String(item).trim())
    .filter(Boolean)
    .join(', ');
}

function hasExplicitAuthorshipStatus(work) {
  if (!work || typeof work !== 'object' || Array.isArray(work)) return false;
  if (typeof work.authorshipStatusPresent === 'boolean') return work.authorshipStatusPresent;
  return Object.prototype.hasOwnProperty.call(work, 'authorshipStatus');
}

/**
 * True only when the data explicitly confirms a single-author attribution.
 * Missing status is deliberately not considered a positive verification.
 */
export function isVerifiedSingleAuthorAttribution(work) {
  return Boolean(
    work && typeof work === 'object' && !Array.isArray(work)
    && hasExplicitAuthorshipStatus(work)
    && normalizeStatus(work.authorshipStatus) === AUTHORSHIP_STATUS.VERIFIED
  );
}

/**
 * Eligibility for legacy author links. A genuinely absent status remains
 * linkable for backwards compatibility, but explicit non-verified values fail.
 */
export function isSingleAuthorAttributionEligible(work) {
  if (!work || typeof work !== 'object' || Array.isArray(work)) return false;
  if (!hasExplicitAuthorshipStatus(work)) return true;
  return normalizeStatus(work.authorshipStatus) === AUTHORSHIP_STATUS.VERIFIED;
}

/**
 * Format attribution without turning missing or non-confirmed status into
 * a positive authorship claim.
 */
export function formatWorkAttribution(work) {
  if (!work || typeof work !== 'object' || Array.isArray(work)) return 'Khuyết danh';

  const statusPresent = hasExplicitAuthorshipStatus(work);
  const status = normalizeStatus(work.authorshipStatus);
  const author = formatAuthorList(work.author) || 'chưa rõ tác giả';

  switch (status) {
    case AUTHORSHIP_STATUS.VERIFIED:
      return `Tác giả được ghi nhận theo hồ sơ đã xác minh: ${author}`;
    case AUTHORSHIP_STATUS.DISPUTED: {
      const traditional = formatAuthorList(work.traditionalAttribution) || author;
      return `Theo truyền thống quy thuộc: ${traditional} (tác quyền còn tranh luận học thuật)`;
    }
    case AUTHORSHIP_STATUS.UNVERIFIED:
      return `Chưa thẩm định: ${author}`;
    case AUTHORSHIP_STATUS.ANONYMOUS:
      return 'Khuyết danh (Vô danh)';
    case AUTHORSHIP_STATUS.CO_AUTHORED: {
      const coAuthors = formatAuthorList(work.authors) || formatAuthorList(work.author);
      return coAuthors ? `Đồng tác giả: ${coAuthors}` : 'Đồng tác giả (danh sách chưa được ghi rõ)';
    }
    default:
      if (!statusPresent) {
        if (Object.prototype.hasOwnProperty.call(work, 'author') && !formatAuthorList(work.author)) {
          return 'Khuyết danh';
        }
        return `Tên ghi trong hồ sơ: ${author}; trạng thái xác minh quy thuộc chưa được ghi rõ.`;
      }
      if (!status) return 'Quy thuộc tác giả chưa thể xác nhận vì trạng thái trong hồ sơ không hợp lệ.';
      return `Quy thuộc tác giả chưa thể xác nhận: ${author} (trạng thái chưa được công nhận).`;
  }
}
