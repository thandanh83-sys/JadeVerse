import test from 'node:test';
import assert from 'node:assert/strict';

import {
  AUTHORSHIP_STATUS,
  isRecommendationWork,
  getRecommendationWorks,
  formatWorkAttribution,
  isSingleAuthorAttributionEligible,
  isVerifiedSingleAuthorAttribution
} from '../js/ai/work-policy.js';

test('recommendation policy rejects malformed records and accepts string or finite numeric IDs', () => {
  const works = [
    null,
    [],
    {},
    { id: '' },
    { id: '   ' },
    { id: NaN },
    { id: Infinity },
    { id: 0 },
    { id: 'valid-id' }
  ];

  assert.deepEqual(
    getRecommendationWorks(works).map(work => work.id),
    [0, 'valid-id']
  );
});

test('recommendation policy normalizes blocked and allowed authorship statuses', () => {
  const works = [
    { id: 'blocked-lower', authorshipStatus: 'unverified' },
    { id: 'blocked-upper', authorshipStatus: ' UNVERIFIED ' },
    { id: 'draft', authorshipStatus: 'draft' },
    { id: 'rejected', authorshipStatus: 'rejected' },
    { id: 'disputed', authorshipStatus: ' DISPUTED ' },
    { id: 'anonymous', authorshipStatus: 'anonymous' },
    { id: 'co-authored', authorshipStatus: 'co-authored' },
    { id: 'verified', authorshipStatus: 'verified' },
    { id: 'unknown', authorshipStatus: 'pending-review' },
    { id: 'legacy-without-status' }
  ];

  assert.deepEqual(
    getRecommendationWorks(works).map(work => work.id),
    ['disputed', 'anonymous', 'co-authored', 'verified', 'legacy-without-status']
  );
});


test('bibliographic verification is independent from authorship and gates established-work recommendations', () => {
  const works = [
    { id: 'authorship-verified-bibliography-pending', authorshipStatus: 'verified', verificationStatus: 'needs-source' },
    { id: 'authorship-disputed-bibliography-pending', authorshipStatus: 'disputed', verificationStatus: 'source-listed-unreviewed' },
    { id: 'unknown-bibliography-status', authorshipStatus: 'verified', verificationStatus: 'pending-review' },
    { id: 'blank-bibliography-status', authorshipStatus: 'verified', verificationStatus: ' ' },
    { id: 'null-bibliography-status', authorshipStatus: 'verified', verificationStatus: null },
    { id: 'blank-authorship-status', authorshipStatus: ' ' },
    { id: 'null-authorship-status', authorshipStatus: null },
    { id: 'verified-bibliography', authorshipStatus: 'verified', verificationStatus: 'verified' },
    { id: 'legacy-no-bibliographic-status', authorshipStatus: 'verified' },
    { id: 'legacy-no-status' }
  ];

  assert.deepEqual(
    getRecommendationWorks(works).map(work => work.id),
    ['verified-bibliography', 'legacy-no-bibliographic-status', 'legacy-no-status']
  );
});

test('disputed collection keeps traditional attribution caveat', () => {
  assert.match(formatWorkAttribution({ id: 'disputed-collection', recordType: 'collection', author: 'Hồ Xuân Hương', authorshipStatus: 'disputed' }), /^Theo truyền thống quy thuộc: Hồ Xuân Hương .*tranh luận/);
});

test('disputed attribution remains discoverable and explicitly qualified', () => {
  assert.equal(
    formatWorkAttribution({
      author: 'Khuyết danh',
      traditionalAttribution: 'Lý Thường Kiệt',
      authorshipStatus: ' DISPUTED '
    }),
    'Theo truyền thống quy thuộc: Lý Thường Kiệt (tác quyền còn tranh luận học thuật)'
  );
});

test('legacy records with a stored author return the name directly when authorship status is absent', () => {
  assert.equal(formatWorkAttribution({ title: 'Truyện Kiều', author: 'Nguyễn Du' }), 'Nguyễn Du');
  assert.equal(formatWorkAttribution({ title: 'Tác phẩm nhiều tác giả', author: [' Nguyễn Du ', ' Trần Tế Xương '] }), 'Nguyễn Du, Trần Tế Xương');
  assert.equal(formatWorkAttribution({ title: 'Tác phẩm khuyết danh' }), 'chưa rõ tác giả');
});

test('author arrays are trimmed, filtered and formatted consistently', () => {
  assert.equal(
    formatWorkAttribution({
      author: [' Nguyễn Du ', '', null, 'Trần Tế Xương '],
      authorshipStatus: AUTHORSHIP_STATUS.CO_AUTHORED
    }),
    'Đồng tác giả: Nguyễn Du, Trần Tế Xương'
  );
});

test('anonymous attribution stays distinct and unverified author names are explicitly qualified', () => {
  assert.equal(
    formatWorkAttribution({ author: 'Tên đang gắn với hồ sơ', authorshipStatus: 'anonymous' }),
    'Khuyết danh (Vô danh)'
  );
  assert.equal(
    formatWorkAttribution({ author: 'Tố Hữu', authorshipStatus: 'UNVERIFIED' }),
    'Quy thuộc tác giả chưa xác minh: Tố Hữu'
  );
});

test('invalid work values and non-string author fields do not throw', () => {
  assert.equal(formatWorkAttribution(null), 'Khuyết danh');
  assert.equal(formatWorkAttribution([]), 'Khuyết danh');
  assert.equal(formatWorkAttribution({ author: { toString: null } }), 'Khuyết danh');
  assert.deepEqual(getRecommendationWorks({ id: 'not-an-array' }), []);
});

test('single-author attribution requires explicit verification for claims but preserves legacy graph compatibility', () => {
  const verified = { id: 'verified', authorshipStatus: 'verified', author: 'Tác giả A' };
  const legacy = { id: 'legacy', author: 'Tác giả B' };
  const anonymous = { id: 'anonymous', authorshipStatus: 'anonymous', author: 'Tác giả C' };
  const coAuthored = { id: 'co-authored', authorshipStatus: 'co-authored', authors: ['Tác giả D', 'Tác giả E'] };
  const disputed = { id: 'disputed', authorshipStatus: 'disputed', author: 'Tác giả F' };
  const malformed = { id: 'malformed', authorshipStatus: null, author: 'Tác giả G' };

  assert.equal(isVerifiedSingleAuthorAttribution(verified), true);
  assert.equal(isVerifiedSingleAuthorAttribution(legacy), false);
  assert.equal(isVerifiedSingleAuthorAttribution(anonymous), false);
  assert.equal(isVerifiedSingleAuthorAttribution(coAuthored), false);
  assert.equal(isVerifiedSingleAuthorAttribution(disputed), false);

  assert.equal(isSingleAuthorAttributionEligible(verified), true);
  assert.equal(isSingleAuthorAttributionEligible(legacy), true);
  assert.equal(isSingleAuthorAttributionEligible(anonymous), false);
  assert.equal(isSingleAuthorAttributionEligible(coAuthored), false);
  assert.equal(isSingleAuthorAttributionEligible(disputed), false);
  assert.equal(isSingleAuthorAttributionEligible(malformed), false);

  assert.equal(formatWorkAttribution(legacy), 'Tác giả B');
  assert.equal(
    formatWorkAttribution({ id: 'legacy-author-link', authorId: 'author-b', author: 'Tác giả B' }),
    'Liên kết authorId trong danh mục: Tác giả B (chưa có trạng thái xác minh tác quyền tường minh)'
  );
  assert.equal(
    formatWorkAttribution({ id: 'normalized-author-link', data: { authorId: 'author-b' }, author: 'Tác giả B', authorshipStatusPresent: false }),
    'Liên kết authorId trong danh mục: Tác giả B (chưa có trạng thái xác minh tác quyền tường minh)'
  );
  assert.equal(formatWorkAttribution(verified), 'Tác giả A');
  assert.match(formatWorkAttribution(coAuthored), /Đồng tác giả/);
  assert.match(formatWorkAttribution({ id: 'unknown', author: 'Tác giả X', authorshipStatus: 'pending-review' }), /chưa thể xác nhận/i);
});


test('collections and collective references are never treated as single-author attributions', () => {
  const collection = {
    id: 'collection-verified',
    recordType: 'collection',
    author: 'Nhiều tác giả',
    authorshipStatus: 'verified'
  };
  const collective = {
    id: 'collective-verified',
    author: 'Nhiều tác giả',
    collectiveAuthorId: 'tac-gia-nhieu-tac-gia',
    authorshipStatus: 'verified'
  };
  const multiAuthor = {
    id: 'multi-author-verified',
    author: 'Tác giả A, Tác giả B',
    authors: ['Tác giả A', 'Tác giả B'],
    authorshipStatus: 'verified'
  };

  for (const work of [collection, collective, multiAuthor]) {
    assert.equal(isVerifiedSingleAuthorAttribution(work), false);
    assert.equal(isSingleAuthorAttributionEligible(work), false);
  }
  assert.match(formatWorkAttribution(collection), /không xác định tác giả riêng/);
  assert.equal(formatWorkAttribution(collective), 'Tập thể/nhóm tác giả: Nhiều tác giả');
  assert.equal(formatWorkAttribution(multiAuthor), 'Đồng tác giả: Tác giả A, Tác giả B');
});

test('collective and anonymous author labels never become verified single-author claims', () => {
  for (const label of ['Nhiều tác giả', 'Dân gian', 'Dân gian Ê-đê', 'Tập thể', 'Khuyết danh', 'Vô danh']) {
    const work = { id: `label-${label}`, author: label, authorshipStatus: 'verified' };
    assert.equal(isVerifiedSingleAuthorAttribution(work), false, label);
    assert.equal(isSingleAuthorAttributionEligible(work), false, label);
  }
  assert.equal(
    formatWorkAttribution({ id: 'label-collective', author: 'Nhiều tác giả', authorshipStatus: 'verified' }),
    'Tập thể/nhóm tác giả: Nhiều tác giả'
  );
  assert.equal(
    formatWorkAttribution({ id: 'label-anonymous', author: 'Khuyết danh', authorshipStatus: 'verified' }),
    'Khuyết danh (Vô danh)'
  );
});

test('verified multi-author arrays stored in author are not single-author claims', () => {
  const work = {
    id: 'verified-author-array',
    author: ['Tác giả A', 'Tác giả B'],
    authorshipStatus: 'verified'
  };
  assert.equal(isVerifiedSingleAuthorAttribution(work), false);
  assert.equal(isSingleAuthorAttributionEligible(work), false);
  assert.equal(formatWorkAttribution(work), 'Đồng tác giả: Tác giả A, Tác giả B');
});

test('conflicting author and authors arrays remain explicitly co-authored', () => {
  const work = {
    id: 'mixed-author-arrays',
    author: ['Tác giả A', 'Tác giả B'],
    authors: ['Tác giả A'],
    authorshipStatus: 'verified'
  };
  assert.equal(isVerifiedSingleAuthorAttribution(work), false);
  assert.equal(isSingleAuthorAttributionEligible(work), false);
  assert.equal(formatWorkAttribution(work), 'Đồng tác giả: Tác giả A, Tác giả B');
});

test('explicit contributor names take precedence over a collective placeholder label', () => {
  const work = {
    id: 'collective-placeholder-with-names',
    author: 'Nhiều tác giả',
    authors: ['Tác giả A', 'Tác giả B'],
    authorshipStatus: 'verified'
  };
  assert.equal(isVerifiedSingleAuthorAttribution(work), false);
  assert.equal(formatWorkAttribution(work), 'Đồng tác giả: Tác giả A, Tác giả B');
});

test('Vietnamese collective labels normalize đ and punctuation consistently', () => {
  const work = { id: 'folk-collective', author: 'Dân gian Ê-đê', authorshipStatus: 'verified' };
  assert.equal(isVerifiedSingleAuthorAttribution(work), false);
  assert.equal(isSingleAuthorAttributionEligible(work), false);
  assert.equal(formatWorkAttribution(work), 'Tập thể/nhóm tác giả: Dân gian Ê-đê');
});

test('normalized records preserve absent bibliographic status separately from explicit empty or pending status', () => {
  assert.equal(isRecommendationWork({ id: 'normalized-legacy' }), true);
  assert.equal(isRecommendationWork({ id: 'normalized-pending', verificationStatus: 'needs-source' }), false);
  assert.equal(isRecommendationWork({ id: 'normalized-empty', verificationStatus: '' }), false);
});
