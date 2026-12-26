/** Canonical rights policy shared by Native Mộc Core and Evidence Contract v2. */
export const RIGHTS_STATUSES = Object.freeze([
    'public_domain', 'licensed', 'authorized', 'restricted', 'unknown'
]);
const RIGHTS_SET = new Set(RIGHTS_STATUSES);
const EXPORTABLE_SET = new Set(['public_domain', 'licensed', 'authorized']);

export function normalizeRightsStatus(value) {
    const status = typeof value === 'string' ? value.trim().toLowerCase() : '';
    if (status === 'permission_granted') return 'authorized';
    if (status === 'public-domain' || status === 'public domain') return 'public_domain';
    if ([
        'copyright_restricted',
        'copyright-restricted',
        'full_text_not_mirrored_without_permission',
        'reading_reference_only_copyright_restricted',
        'restricted_read_only'
    ].includes(status)) return 'restricted';
    return RIGHTS_SET.has(status) ? status : 'unknown';
}

export function resolveRightsStatus(record = {}, suppliedData = null) {
    const data = suppliedData && typeof suppliedData === 'object' && !Array.isArray(suppliedData)
        ? suppliedData
        : (record?.data && typeof record.data === 'object' && !Array.isArray(record.data) ? record.data : {});
    const explicit = data.rightsStatus ?? data.rights_status ?? record?.rightsStatus ?? record?.rights_status;
    const normalized = normalizeRightsStatus(explicit);
    if (normalized !== 'unknown') return normalized;

    const sourceStatus = [
        record?.sourceStatus, record?.source_status, record?.recordStatus,
        record?.contentReferenceStatus, record?.textStatus,
        data.sourceStatus, data.source_status, data.recordStatus,
        data.externalTextStatus, data.contentReferenceStatus, data.textStatus
    ].filter(value => typeof value === 'string').join(' ').toLowerCase();

    if (/(copyright[_-]restricted|full_text_not_mirrored_without_permission|reading_reference_only_copyright_restricted)/.test(sourceStatus)) {
        return 'restricted';
    }
    return 'unknown';
}

export function canExportFullText(recordOrStatus) {
    const status = typeof recordOrStatus === 'string'
        ? normalizeRightsStatus(recordOrStatus)
        : resolveRightsStatus(recordOrStatus, recordOrStatus?.data);
    return EXPORTABLE_SET.has(status);
}

function normalizeForProtectedMatch(value) {
    return String(value || '')
        .normalize('NFD')
        .replace(/[\\u0300-\\u036f]/g, '')
        .toLowerCase()
        .replace(/đ/g, 'd')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()
        .replace(/\\s+/g, ' ');
}

/** Deterministic fail-closed check for verbatim echoes from non-exportable sources. */
export function protectedSourceTextLeaks(answer, records = []) {
    if (typeof answer !== 'string' || !answer.trim() || !Array.isArray(records)) return false;
    const normalizedAnswer = normalizeForProtectedMatch(answer);
    if (!normalizedAnswer) return false;
    const paddedAnswer = ' ' + normalizedAnswer + ' ';
    for (const record of records) {
        if (!record || typeof record !== 'object' || canExportFullText(record)) continue;
        for (const source of [record.body, record.content, record.summary]) {
            if (typeof source !== 'string' || !source.trim()) continue;
            const normalizedSource = normalizeForProtectedMatch(source);
            if (normalizedSource.length >= 32 && normalizedAnswer.includes(normalizedSource)) return true;
            for (const line of source.split(/\\r?\\n/)) {
                const normalizedLine = normalizeForProtectedMatch(line);
                if (normalizedLine.length >= 24 && paddedAnswer.includes(' ' + normalizedLine + ' ')) return true;
            }
        }
    }
    return false;
}
