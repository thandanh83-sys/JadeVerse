import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = path => JSON.parse(readFileSync(resolve(ROOT, path), 'utf8'));

const authorCatalog = readJson('data/van/tac-gia/danh-muc.json');
const workCatalog = readJson('data/van/tac-pham/danh-gia/danh-muc.json');
const authorsById = new Map(authorCatalog.map(author => [author.id, author]));
const authorProfiles = new Map(
    authorCatalog.map(author => [
        author.id,
        readJson(`data/${author.file}`)
    ])
);

const relationFields = [
    'authorId',
    'collectiveAuthorId',
    'traditionalAttributionId',
    'attributionCandidateId',
    'authorSubjectId'
];

test('all catalog works have one explicit, resolvable authorship relation and an author label', () => {
    assert.equal(workCatalog.length, 94);
    for (const work of workCatalog) {
        const relations = relationFields.filter(field =>
            typeof work[field] === 'string' && work[field].trim()
        );
        assert.equal(relations.length, 1, `${work.id} must have exactly one authorship relation`);
        assert.equal(typeof work.author, 'string', `${work.id} is missing its author/attribution label`);
        assert.ok(work.author.trim(), `${work.id} has a blank author/attribution label`);
        const relationId = work[relations[0]];
        assert.ok(authorsById.has(relationId), `${work.id} references unknown author profile ${relationId}`);
    }
});

test('author profiles mirror catalog links without promoting uncertain works to confirmed works', () => {
    for (const work of workCatalog) {
        const relation = relationFields.find(field =>
            typeof work[field] === 'string' && work[field].trim()
        );
        const profile = authorProfiles.get(work[relation]);
        assert.ok(profile, `${work.id} has no target author profile`);

        if (relation === 'authorId') {
            assert.ok(
                profile.works?.some(item => item.id === work.id),
                `${work.id} is missing from ${profile.id}.works`
            );
            if (Object.prototype.hasOwnProperty.call(work, 'authorshipStatus')) {
                assert.equal(
                    work.authorshipStatus,
                    'verified',
                    `${work.id} has an explicit non-verified authorship status but uses authorId`
                );
            }
        } else if (relation === 'collectiveAuthorId') {
            assert.ok(
                profile.collectiveWorks?.some(item => item.id === work.id),
                `${work.id} is missing from ${profile.id}.collectiveWorks`
            );
            assert.ok(
                ['anonymous', 'co-authored'].includes(work.authorshipStatus),
                `${work.id} must retain its anonymous or co-authored status`
            );
        } else if (relation === 'traditionalAttributionId') {
            assert.ok(
                profile.attributedWorks?.some(item => item.id === work.id),
                `${work.id} is missing from ${profile.id}.attributedWorks`
            );
            assert.equal(work.authorshipStatus, 'disputed');
        } else if (relation === 'attributionCandidateId') {
            assert.ok(
                profile.unverifiedAttributions?.some(item => item.id === work.id),
                `${work.id} is missing from ${profile.id}.unverifiedAttributions`
            );
            assert.equal(work.authorshipStatus, 'unverified');
        } else if (relation === 'authorSubjectId') {
            assert.ok(
                profile.collections?.some(item => item.id === work.id),
                `${work.id} is missing from ${profile.id}.collections`
            );
            assert.equal(work.recordType, 'collection');
        }
    }
});

test('author relation counters match the catalog and profile-only bibliography is preserved', () => {
    for (const [authorId, profile] of authorProfiles) {
        const counts = {
            authorIdLinks: workCatalog.filter(work => work.authorId === authorId).length,
            disputedAttributions: workCatalog.filter(work => work.traditionalAttributionId === authorId).length,
            unverifiedAttributions: workCatalog.filter(work => work.attributionCandidateId === authorId).length,
            authorCollections: workCatalog.filter(work => work.authorSubjectId === authorId).length,
            collectiveWorks: workCatalog.filter(work => work.collectiveAuthorId === authorId).length
        };
        const hasCatalogueRelations = Object.values(counts).some(value => value > 0);
        if (!hasCatalogueRelations) continue;
        // `singleAuthor` is a legacy profile counter key. Its value counts
        // authorId links only; it does not certify authorship when the status
        // field is absent from a legacy catalogue record.
        const expectedProfileCounts = {
            singleAuthor: counts.authorIdLinks,
            disputedAttributions: counts.disputedAttributions,
            unverifiedAttributions: counts.unverifiedAttributions,
            authorCollections: counts.authorCollections,
            collectiveWorks: counts.collectiveWorks
        };
        const actualProfileCounts = Object.fromEntries(
            Object.keys(expectedProfileCounts).map(key => [
                key,
                profile.catalogRelationCounts?.[key]
            ])
        );
        assert.deepEqual(
            actualProfileCounts,
            expectedProfileCounts,
            `${authorId} has stale catalog relation counts`
        );
    }

    const nguyenDu = authorProfiles.get('tac-gia-nguyen-du');
    assert.ok(
        nguyenDu.works.some(work => work.id === 'thanh-hien-thi-tap' && work.recordStatus === 'profile-only'),
        'pre-existing profile-only bibliographic items must not be deleted'
    );
});

test('author profile reverse indexes exactly mirror all catalog relations', () => {
    const mappings = [
        ['authorId', 'works'],
        ['collectiveAuthorId', 'collectiveWorks'],
        ['traditionalAttributionId', 'attributedWorks'],
        ['attributionCandidateId', 'unverifiedAttributions'],
        ['authorSubjectId', 'collections']
    ];

    for (const [authorId, profile] of authorProfiles) {
        for (const [catalogField, profileField] of mappings) {
            const expectedIds = workCatalog
                .filter(work => work[catalogField] === authorId)
                .map(work => work.id)
                .sort();
            // Keep bibliography items that exist only in the author profile,
            // but compare every catalogued item against the canonical catalog.
            const actualIds = (profile[profileField] || [])
                .filter(item => workCatalog.some(work => work.id === item.id))
                .map(item => item.id)
                .sort();

            assert.deepEqual(
                actualIds,
                expectedIds,
                `${profile.id}.${profileField} must exactly mirror ${catalogField}`
            );
            assert.equal(
                new Set(actualIds).size,
                actualIds.length,
                `${profile.id}.${profileField} must not duplicate catalog work IDs`
            );
        }
    }
});


test('work detail files mirror catalogue identity and attribution labels', () => {
    for (const work of workCatalog) {
        const detail = readJson(`data/${work.file}`);
        assert.equal(detail.id, work.id, `${work.id} detail file has a mismatched ID`);
        assert.equal(detail.title, work.title, `${work.id} detail file has a mismatched title`);
        assert.equal(
            detail.author,
            work.author,
            `${work.id} detail attribution label differs from the canonical catalogue`
        );
    }
});


test('author archive scopes point to the assessment classification archive', () => {
    const expectedScope = 'data/van/tac-pham/danh-gia/phan-loai/ho-so-cho-xac-minh.json';
    assert.ok(readFileSync(resolve(ROOT, expectedScope), 'utf8').length > 0);

    for (const profile of authorProfiles.values()) {
        if (!profile.archiveRelationCounts) continue;
        assert.equal(
            profile.archiveRelationCounts.scope,
            expectedScope,
            `${profile.id} has a stale archive relation scope`
        );
    }
});
