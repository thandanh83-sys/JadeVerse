## Manifest checks, path documentation and answer transcript — 2026-12-11

Repairs committed directly to `main`:
- `5a9f3d67ec50`: removed the invalid requirement for the nonexistent `js/ai/agents/index.js` from the manifest regression test and workflow. The recursive manifest test continues to compare the complete discovered JavaScript file set and retains checks for existing nested modules.
- `5a9f3d67ec50`: corrected the README archive path to `data/tac-pham/cho-xac-minh/`.
- `5a9f3d67ec50`: Browser E2E now records raw answers for public Q&A, contextual follow-up, memory, native RAG and offline questions in `test-results/report.json` and the console summary.

Verification after the commit:
- Read back all four changed files from `main`; confirmed the nonexistent module is no longer required and the answer transcript fields are present.
- Actions for commit `5a9f3d67ec50`: Validate Data run `48767771866`, Auto Update Manifests run `48767772036`, native runtime run `48767772035`, Browser E2E run `48767771923`. At checkpoint time, the data/runtime/browser jobs were queued and manifest generation was pending; no passing result is claimed.
- Full runtime and browser behavior remains unverified until these workflows complete.

## Safe metadata migration and CI queue corrections — 2026-12-11

Findings:
- The one-time catalogue-to-detail metadata migration embedded in the manifest workflow trusted the catalogue `file` path and author ID. A malformed or symlinked path could make the migration read or write outside its intended detail directory.
- Repeated commits caused a large backlog of redundant validation runs. The first concurrency-group change also allowed a `workflow_run` validation to cancel a `push` validation for the same ref.

Repairs committed directly to `main`:
- `1b8f2cf0c0c8`: constrain migration paths to the expected `data/tac-pham` or `data/tac-gia` subtree; reject traversal, absolute paths, symlink components and unresolved paths.
- `bc4bb6c98110`: stop silently skipping malformed catalogue rows, missing work detail paths and unsafe author IDs during migration.
- `57abeff3aa00`: reject a symlinked `data` root in the migration.
- `24ff37b37653`, `e470f1acdde0`: keep only the latest data/runtime validation run for each ref.
- `06a1b42d4c6b`, `2d51c5953222`: isolate validation concurrency by GitHub event type so a `workflow_run` does not cancel the corresponding `push` run.

Validation:
- The latest `Validate Data`, `Validate Văn Hiến native runtime`, and `Auto Update Manifests` runs were queued/pending when checked.
- No passing CI result is claimed. The embedded migration guard has not yet been exercised by a completed workflow run.

## Collective placeholder versus explicit contributor names — 2026-12-11

Finding:
- A verified record may use a collective placeholder in `author` while listing named contributors in `authors`. Prior formatting could prefer the placeholder and hide the available names.

Repair committed directly to `main`:
- `d4f0023f285d`: prefer the explicit contributor list when it contains multiple named people, while retaining the collective/anonymous guard against single-author claims.
- `253cf0485d0b`: add a regression test for a collective placeholder with named contributors.

Validation:
- Work-policy tests are queued in GitHub Actions; no passing result is claimed.

## Author-array precedence and symlinked data-root guards — 2026-12-11

Findings:
- When `author` and `authors` both contained contributor names, the display formatter could choose only one field and hide contributors from the other.
- Data-root symlinks needed an explicit guard before recursive scans; otherwise a scan that returned no entries could silently produce an incomplete graph.

Repairs committed directly to `main`:
- `d069d6885a8b`: combine and deduplicate both author arrays before formatting co-authorship.
- `4bcbdabc1639`: test conflicting author arrays.
- `d4f0023f285d`: prefer explicit contributor names over a collective placeholder such as `Nhiều tác giả`.
- `253cf0485d0b`: test that named contributors take precedence over the placeholder.
- `70b448dfa083`: reject a symlinked data root before building the system map.
- `cbce16966681`: add a regression test for a symlinked data root.

Validation:
- Tests were added, but the matching GitHub Actions runs remained queued when checked.

## Conflicting legacy author-array fields — 2026-12-11

Finding:
- A record can carry multiple names in either `author` or `authors`. If both fields exist but differ, formatting from only one array could hide a co-author listed in the other field.

Repair committed directly to `main`:
- `d069d6885a8b`: merge and deduplicate both author arrays before formatting a verified multi-author attribution.
- `4bcbdabc1639`: add a regression test for conflicting `author` and `authors` arrays.

Validation:
- The work-policy test suite must pass before treating the attribution repair as verified.

## Multi-author array and repository-wide data symlink guards — 2026-12-11

Findings:
- Some legacy records store several contributors in the `author` array instead of the separate `authors` field. The attribution policy and system-map builder did not consistently treat that shape as collective/co-authored, so a verified record could be mistaken for a single-author work.
- The data-system map and manifest generator could follow symlinked data assets while scanning, even though their detail-path resolvers already rejected unsafe symlink components.

Repairs committed directly to `main`:
- `78189da2f91f`: detect multi-author arrays stored in `author` and preserve the co-author label.
- `90a3913616f4`: add a regression test for verified multi-author arrays.
- `f9a60d1df479`: prevent system-map `authored-by` edges for multi-author arrays.
- `567118eacee4`: add graph regression coverage for multi-author arrays.
- `e19ed79e9649`, `06c436145b64`: fail closed when system-map scans encounter symlinked data paths.
- `f81c8980ef96`, `bd76b66b9ed0`: fail closed when manifest scans or writes encounter symlinked paths.
- `2ce1a0c7e401`, `88665b57e105`, `41ac9d8432d1`: reject symlink components in catalogue and genre module paths.

Validation:
- Regression tests cover the new array shape and symlinked scan/write paths.
- GitHub Actions was still queued/cancelled during the high-volume commit sequence; passing CI is not claimed.

## Collective attribution and symlink-safe manifest scans — 2026-12-11

Findings:
- Verified records labelled only with collective/anonymous names such as `Nhiều tác giả`, `Dân gian`, `Dân gian Ê-đê`, `Tập thể`, `Khuyết danh` or `Vô danh` could still be interpreted as single-author works when they lacked a structured collective ID.
- The system-map graph could create an individual `authored-by` edge for a verified collection or collective record with an `authorId`, even though its separate attribution edge correctly represented a group reference.
- Manifest and system-map file scans followed symlinked files and could hash or include content outside the intended repository data tree.

Repairs committed directly to `main`:
- `5945e1fd4800`, `93fa9197be3c`: normalize Vietnamese attribution labels correctly, including combining marks, `đ`, and punctuation.
- `a4f38c11bc51`: preserve the distinction between collective labels and true co-author lists while preventing collective/anonymous labels from becoming single-author claims.
- `283853eb0db1`: cover Vietnamese collective-label normalization.
- `fa275979f74d`: prevent collection, collective, multi-author and anonymous records from generating individual `authored-by` edges.
- `76e3b8dadc07`, `7db7be9af295`: add graph regression coverage for collective and anonymous attribution labels.
- `e19ed79e9649`, `06c436145b64`: reject symlinked files during system-map scans and test the rejection.
- `f81c8980ef96`, `bd76b66b9ed0`: reject symlinked paths during manifest scans and writes, with regression tests for asset scans and manifest destinations.
- `2ce1a0c7e401`, `88665b57e105`, `41ac9d8432d1`: reject symlink components in catalogue and genre module paths, including parent directories.
- `c9b8d68d782d`, `38720b6128a8`: reject conflicting author IDs between work detail files and catalogue rows.
- `b6dd4266620a`, `b6e36be915e8`: validate author IDs independently in both detail and catalogue records and test the detail-only references.

Validation:
- Regression tests were added for collective labels, collection graph edges, symlinked data paths, and conflicting/detail-only author IDs.
- GitHub Actions runs for Validate Data and native runtime were queued or skipped while the branch was receiving concurrent commits; no passing result is claimed yet.

## Symlinked parent-directory hardening — 2026-12-11

Additional follow-up findings:
- Checking only the final detail file or resolved destination was insufficient if an intermediate parent directory was a symlink. The path could resolve within a broad root while still aliasing another location, and the error handling needed to fail closed for symlink loops and filesystem resolution errors.

Additional repairs committed directly to `main`:
- `2ce1a0c7e401`: reject symlink components in catalogue detail paths.
- `88665b57e105`: reject symlink components in genre module paths.
- `41ac9d8432d1`: apply the same rule to system-map genre module paths.
- `a14612c6afd0`: add tests for symlinked parent directories in data paths.
- `dd8ff9b667f8`: add tests for symlinked genre-module directories in the graph builder.

Validation:
- Resolvers now walk every path component from the data root and reject symlinks before reading or writing.
- Filesystem resolution errors and symlink loops are handled as unsafe paths.
- Python CI pending.

## Author foreign-key validation extended to detail JSON — 2026-12-11

Finding:
- The initial author-reference validator checked the catalogue rows but did not inspect the corresponding nested work-detail JSON. An invalid `authorId`, `traditionalAttributionId` or `collectiveAuthorId` present only in a detail file could therefore remain undetected.

Repair committed directly to `main`:
- `b6dd4266620a032140551f90bf36d4c51801b1a7`: validate author-reference fields in both work catalogue rows and their resolved detail JSON; detect mismatches when a field is present in both places.
- `b6e36be915e8761e43e64a7375be32499d14133b`: update the detail-reference regression test to exercise the resolved detail path.

Validation:
- The first 12 nested work-detail files were spot-checked; their structured author IDs are carried by the catalogue rather than duplicated in those detail files. The validator now checks both representations without requiring optional fields to be duplicated.
- Full Python data validation remains pending CI.

## Symlink rejection across data tooling — 2026-12-11

Finding:
- Resolved-path containment alone still allowed symlinks whose targets remained inside the same catalogue directory. Such links can alias another record's path and bypass lexical path-owner checks; the recursive normalizer already skips symlinks, so validators and splitters needed the same explicit policy.

Repair committed directly to `main`:
- `60663607b7e8a86bdc9cdffc0773e6754a115e0c`: reject any symlink component in work detail destinations, including internal catalogue symlinks.
- `2e4089caadff1ab1b343a08e0968eeb3fb0f18cb`: apply the same no-symlink rule to author detail destinations.
- `8a9b87c315bd21146771c0fc0b9536caa5ebe078`: reject symlinked catalogue detail files and genre modules in the validator.
- `ba7ef385e11b09ec533eb564fe086fe18d9b6a39`: reject symlinked genre modules in the system-map builder.
- `7753d3214e93ca42326948cd3f172328a075c9bb`: add regression coverage for symlinked catalogue and genre module inputs.
- `04511f6628a6d7ec57d74c7d6b0fec86c1efcf17`: qualify the genre resolver through its module namespace in the symlink test.

Validation:
- Both external and internal symlink paths are rejected before read/write operations.
- Python CI pending.

## Repository map symlink-safe file inspection — 2026-12-11

Finding:
- `tools/build_repository_map.py` used `Path.is_file()` followed by `read_bytes()` for every tracked path. For a tracked symlink to a file outside the repository, the map builder followed the link and read the external target's bytes.

Repair committed directly to `main`:
- `01ede9ee6fa53357ffdcedc351d0e9ed2aadc216`: represent tracked symlinks by their link text and metadata, never read their targets; skip content parsing for symlink entries.
- `55d4d56cc603ef393872afb16a22ca2c45d23e31`: add a regression test proving that a symlink target's content is not read.

Validation:
- Regular tracked files retain their existing hashing and reference scanning.
- Repository-map Python tests pending CI.

## Recursive normalizer symlink handling — 2026-12-11

Finding:
- After changing `normalize_all.py` to recursively discover nested detail files, its discovery function would also return symlinked JSON files. `inspect_file()` would then follow a symlink and read content outside the catalogue tree.

Repair committed directly to `main`:
- `16ee7d02370b818285c825e39a4437c77813de35`: exclude symlinked detail files from recursive normalization discovery.
- `a8d80f60dc999ca5e3dc83040d315c3839085e74`: add a symlink-file regression test.

Validation:
- Regular nested detail JSON files remain included; archive directories remain excluded.
- Python CI pending.

## Genre JavaScript module path confinement — 2026-12-11

Finding:
- Both `tools/validate_data.py` and `tools/build_data_map.py` joined category/genre `file` metadata to `DATA` and read the resulting JavaScript file without verifying that the resolved path stayed inside `data/tac-pham/`. Lexical parent traversal or a symlinked module directory could make these read-only tools inspect files outside the intended data subtree.

Repair committed directly to `main`:
- `f0df96aab702699231dfeebfd33b67f2b38ba478`: add a confined module-path resolver to the data validator and use it for category and genre modules.
- `f35f1cf89d1a8c3bcac905d20ce63e757960cf61`: apply the same boundary before the system-map builder reads genre modules.
- `24f88b14b6637d583140f06eb1d694e8e0b91042`: add tests for valid, absolute, parent-traversal, cross-catalogue and Windows-separator paths.
- `ded6037d663f4d4af496969b372aeec266090b83`: ensure the regression covers a single backslash separator.

Validation:
- Current category and genre module paths are rooted under `data/tac-pham/`; the valid-path test checks an existing category module.
- Python CI pending.

## Split-tool symlink escape protection — 2026-12-11

Finding:
- The splitter path validators rejected lexical `..` and absolute paths, but writes still used the unresolved destination path. If `data/tac-pham/` or `data/tac-gia/` (or a nested destination parent) were a symlink outside the expected catalogue root, the split tools could write through that symlink.

Repair committed directly to `main`:
- `cf56fea0deda70f8bd86f836efd6a08c5d3a5eb9`: verify the resolved work destination remains inside the resolved `data/tac-pham/` directory and that this directory itself remains inside `data/`.
- `fee1d71eeeb93741e71610dbe3d7761c5e89077d`: apply the same resolved-path boundary check to author destinations.
- `9917dca195d55096f86f279838b105793bfab6a7`: add symlink-escape regression tests for both splitters.

Validation:
- The checks occur during planning, before any detail or catalogue file is written.
- Python splitter tests remain pending CI.

## Shared authorship policy — collection and collective-record classification — 2026-12-11

Finding:
- The shared `isVerifiedSingleAuthorAttribution()` and `isSingleAuthorAttributionEligible()` helpers used only the status token. A collection with `authorshipStatus: verified`, a record with `collectiveAuthorId`, or a record with multiple names in `authors[]` could therefore be treated as a single-author record by downstream author graphs and history/knowledge capabilities.
- `formatWorkAttribution()` also returned a raw author name for a verified collection record.

Repair committed directly to `main`:
- `1851fc943a339fbe49c4746ab950d2378d0212e8`: centralize collection/collective detection; exclude these records from single-author eligibility and verified single-author claims; format collection and collective records explicitly.
- `c19414207692e772835c69fd278b82c5898de665`: add regression tests for verified-looking collections, collective-author IDs and multiple-author arrays.

Impact:
- DataHub author relations, history, knowledge and any future caller of the shared policy no longer treat collections/collective records as single-author works.
- Explicit verified single-author records and legacy single-author compatibility remain supported.

Validation:
- Work-policy Node tests pending CI.

## Character capability collection-attribution guard — 2026-12-11

Finding:
- The character capability now preserved disputed/unverified author labels, but still passed collection records to `formatWorkAttribution()`. A collection may have a populated or verified catalogue author field for grouping purposes, but it does not establish one individual author for the entire collection.

Repair committed directly to `main`:
- `284a00ca6e78a8f3732be506e4ab8ef210a98b60`: label collection evidence as a topic/collection record without assigning one author.
- `8f4f8c15fb8943e7806c77034d1c7393b77c6e14`: add a regression test for a verified-looking multi-author collection record.

Validation:
- Character attribution tests now cover disputed, unverified and collection records; runtime CI pending.

## Work-detail author foreign-key validation — 2026-12-11

Finding:
- The author-reference validator checked `authorId`, `traditionalAttributionId` and `collectiveAuthorId` only on lightweight work catalogue rows. The same structured fields can also exist in a work's detail JSON, so an invalid ID stored only in the detail file could escape validation.

Repair committed directly to `main`:
- `2348fd88dd7083337f499c285aad7dc52a32ca81` (subsequently refreshed as `0100253877c4e2b724275fe3e77e463e2ca9cd60`): merge detail fields with catalogue fields before validating all structured author references; catalogue values retain precedence.
- `a44419dec81400c2d375cbe3355c5f46f6d7f1df`: add a regression test for a dangling author ID that appears only in the detail JSON.
- `d1943d6bbe5f8e9dc92b3c31549238324ec84dd0`: isolate the regression test from repository filesystem paths so it tests the validation logic deterministically.

Validation:
- The Validate Data and native-runtime workflows were queued when checked; their results must be read before declaring the batch passed.

## Split-tool detail-path ownership protection — 2026-12-11

Finding:
- `split_works.py` and `split_authors.py` rejected duplicate destination paths within the incoming batch, but did not account for paths still owned by catalogue records omitted from the current master snapshot. An update to an existing ID could therefore overwrite another record's detail file and leave the omitted record pointing to the overwritten file.

Repair committed directly to `main`:
- `ab365326635a254d39b6b7780b38b3423e2c70d5`: detect existing work-detail path owners and reject reuse while the old owner is not included in the incoming batch.
- `5c17fad3f8ba7d9ea3f8fa989cfd25f64f7a15f4`: add regression coverage proving a conflicting work update leaves both the detail file and catalogue unchanged.
- `d830de49936e3f72dcf7c42103b4dfdefe0675bd`: apply the same existing-path ownership protection to author detail files.
- `ba982331570560e598c0c653fbc1667d8289c4ed`: normalize legacy `./data/...` and `data/...` author path spellings before checking existing ownership.
- `80b821361bb4429efa3443ac72fb57a12ace7c49`: cover a prefixed legacy path in the author collision regression.
- `de295175b0c9d5784be414ce6d921600ddfd2593`: run the split-tool path ownership tests in Validate Data.

Validation:
- The protection allows a path to be reused only when its previous owner is also part of the incoming batch (so that the owner can move to a different path) and the incoming batch itself has no duplicate destination.
- Splitter regression tests remain pending CI.

## Repository map JSON manifest path coverage — 2026-12-11

Finding:
- `build_repository_map.json_references()` handled path values and arrays, but not dictionary keys. The data version manifest stores its file paths as keys under `files` (path -> Git blob SHA-1), so the repository map omitted those static local dependencies even though `JSON_PATH_KEYS` included `files`.

Repair committed directly to `main`:
- `69da8df4e861040123fcc36cb2b0c134c3a203b2`: traverse path-bearing JSON dictionaries and collect repository-relative path keys as static references.
- `15e5c48c11cda5f480fd1725732fa3683d9c08ac`: add a regression test for data-version manifest file keys.

Validation:
- The new test verifies both nested work-detail and author-detail path keys are discovered.
- The repository map will be regenerated by Auto Update Manifests after this review batch; no generated map update is claimed yet.

## Repository map Mộc footprint classification — 2026-12-11

Finding:
- In `tools/build_repository_map.py::moc_footprint()`, the broad `js/ai/capabilities/` prefix check appeared before the exact `js/ai/capabilities/semantics.js` rule. The exact shared-semantics rule was unreachable, so the repository map mislabeled the shared capability semantics module as a normal owned capability.

Repair committed directly to `main`:
- `8de30739b15adecba83ae5c508811ff6ac8d9915`: evaluate the exact shared-semantics rule before the general capability prefix.
- `45ebc4466e702d4f970ac504739b414041d82ef1`: add tests for the shared semantics and ordinary capability footprints.
- `5b8bbbe2a4b662fec023b8208d5b380573a8c7d8`: run the new repository-map footprint test in Validate Data.

Validation:
- The change affects generated repository-map metadata only; it does not alter runtime routing.
- The map will be regenerated by Auto Update Manifests after the current main-branch review batch settles.

## System-map structured author-reference graph — 2026-12-11

Finding:
- `tools/build_data_map.py` only constructed work-to-author `authored-by` edges by normalized display-name matching, and only when `authorshipStatus` was explicitly `verified`. It ignored structured `authorId`, `traditionalAttributionId` and `collectiveAuthorId` fields, so the generated system graph did not represent the catalogue's explicit author-reference relationships. It was correct not to turn unverified links into `authored-by` edges, but it omitted the distinct reference relationships entirely.

Repair committed directly to `main`:
- `39dddbbad7652a0c4b4e5003d8cdff962bcc645d`: create separate `author-id-reference`, `traditional-attribution` and `collective-attribution` edges without asserting authorship.
- `419d1a981edf567971deb2a8360633506a46087c`: add regression coverage against the actual author/work catalogues.
- `c3e746b13395c9abf055029446ab494fb1f74cfb`: when a work is explicitly verified and has `authorId`, use that ID as the authoritative `authored-by` target instead of a potentially conflicting name match.
- `e846fbdc05dabd3c308857cdd23a08fce59e95f7`: assert that any `authored-by` edge is backed by explicit `authorshipStatus: verified`.
- `7227820e5aa4dd2e027b3e500c4c2c9f48041c91`: allow additional structured references present in detail records as well as catalogue rows.

Current data:
- Catalogue contains 64 `authorId`, 3 `traditionalAttributionId` and 23 `collectiveAuthorId` references; all target IDs were previously cross-checked against the author catalogue.
- Current work catalogue has no explicitly verified authorship statuses; therefore no individual `authored-by` edges are expected from the current data. The new reference edge types preserve links without upgrading authorship certainty.

Validation:
- `tests/test_build_data_map.py` runs the full read-only map builder and checks the generated edge set.
- Validate Data CI remains pending.

## Author foreign-key validation coverage — 2026-12-11

Finding:
- `tools/validate_data.py` checked that `authorId`, when present, was a non-empty string, but did not verify that it existed in the author catalogue. It also did not validate the foreign keys `traditionalAttributionId` and `collectiveAuthorId`. Invalid author references could therefore pass the data validator.

Repair committed directly to `main`:
- `018f14bcc9607fd06cf7527b57624137396364d3`: validate all three author reference fields against the actual author ID set.
- `b26f37560cd6812e386b7c0eb162d159a788963d`: add regression tests for missing author IDs and empty reference fields.

Current-data cross-check:
- `authorId`: 64 present, 0 unresolved.
- `traditionalAttributionId`: 3 present, 0 unresolved.
- `collectiveAuthorId`: 23 present, 0 unresolved.
- The repair strengthens future validation; no current catalogue references were rewritten.

Validation:
- Python unit tests and Validate Data workflow pending.

## Python catalogue-specific detail path validation — 2026-12-11

Finding:
- `tools/validate_data.py::resolve_catalog_detail()` checked that a detail path remained inside the repository root, but it did not check that a work catalogue row pointed inside `data/tac-pham/` or that an author row pointed inside `data/tac-gia/`. A cross-catalogue reference to an existing JSON file with matching `id` and `title` could pass this validation even though the record was stored in the wrong catalogue.

Repair committed directly to `main`:
- `73202873c8d5856e520d1aa45052e617d56baec4`: require the resolved detail path to remain both inside the repository and inside the catalogue-specific detail directory.
- `4efdac6397b1cf4e984eb33f7da142230862ff4a`: add tests for work-to-author cross-links, author-to-work cross-links and valid nested work files.
- `4d2fdf2d7969b953c0e89d36ccd38d766439166f`: include the new focused validator test in Validate Data.

Validation:
- Existing data path conventions remain supported: work records can be nested below `data/tac-pham/`; author records remain below `data/tac-gia/`.
- Python CI has not completed for this batch yet.

## Offline cache content-integrity verification — 2026-12-11

Findings:
- `data-version.json` explicitly declares `hashAlgorithm: git-blob-sha1` and supplies Git blob SHA-1 hashes, but the downloader previously trusted HTTP 200 responses and wrote them to Cache Storage without verifying bytes against the manifest. A corrupted/stale response could be cached and then marked complete.
- Existing cache entries were treated as valid solely because `cache.match()` returned an OK response and the local manifest hash matched; their stored bytes were not rechecked.
- Invalid/non-string hash values were silently skipped, allowing malformed manifest entries to be omitted from the download queue.

Repairs committed directly to `main`:
- `3fb78bfc5dd0c40cd4b390d57ba40d7978929a0d`: calculate Git blob SHA-1 from response bytes and verify every downloaded asset before caching it.
- `9a9aa3ca7a8eb7af9a7db2519b7c330b94487de2`: use the required Git blob NUL delimiter in the hash preimage.
- `f3e6958bf5f54a74eab6addb0caae528804f5fdb`: reject unsupported hash algorithms and malformed SHA-1 manifest entries rather than silently skipping them.
- `a20bdf3085b4d4b94d08ee6ae2bc3eb96910bd4d`: test malformed hashes and unsupported algorithms.
- `6e9ba5f06900424fc7ed7c2d493c84c115e31f36`: align assertions with the offline downloader's explicit error result.
- `b84a5b59b896d432737fff37179fc10d3a398257`: verify existing cached bytes against the expected Git blob hash before reusing them; queue corrupted entries for re-download.
- `10b2e136bb3a0556b1ae6c1c62184b322a27ac85`: add a regression test for re-downloading a corrupted cached response.

Validation:
- The current manifest declares `git-blob-sha1`; sample hashes are 40-character hexadecimal values.
- Offline lifecycle tests now cover correct Git blob hashes, corrupted network responses, malformed hashes, unsupported algorithms and corrupted existing cache entries.
- Runtime CI remains pending; do not mark these tests passed until the matching workflow completes.

## DataHub exact-name ambiguity repair — 2026-12-11

Finding:
- `IDRouter.resolveIdFromQuery()` returned immediately on the first exact title/alias match. If multiple records shared the same normalized exact title, resolution depended on catalogue order instead of returning an ambiguity result. The later partial-match branch already rejected equally specific collisions, but the exact-match branch did not.

Repair committed directly to `main`:
- `b8477eda1b87b833f9554b9d985b50c58ae4a70f`: collect all exact title/alias matches and resolve only when they point to one unique record ID; return `null` for collisions.
- `2c91dc1fab8062289e712038e87660113705d559`: add regression tests for duplicate exact titles and a unique alias.

Validation:
- Existing partial-match ambiguity handling remains unchanged.
- Runtime Node tests pending.

## DataHub entity projection own-property guard — 2026-12-11

Finding:
- `SourceManager.getEntity()` blocked `__proto__`, `prototype` and `constructor`, but read requested fields using ordinary property access. A caller requesting inherited names such as `toString`, `valueOf` or `hasOwnProperty` could receive prototype methods from the metadata/detail object's prototype rather than fields actually present in the JSON record.

Repair committed directly to `main`:
- `6c998064204487953bace3dd25a98e0b6ed1b6ea`: only project fields that are own properties of metadata or detail objects.
- `cf17052b5b65ac98982fa39bdb952de17fa75400`: add regression coverage for inherited property names and prototype-sensitive fields.

Validation:
- The explicit blocked-field list remains in place; the new own-property check also prevents inherited values from being treated as record data.
- Runtime CI pending.

## DataHub detail-path boundary hardening — 2026-12-11

Finding:
- `IDRouter.getDetailUrl()` previously prefixed a catalogue-provided `file` value and passed it directly to `fetch()`. It did not enforce the expected work/author catalogue directory or reject parent traversal, absolute URLs, encoded traversal, malformed escapes or Windows separators. A malformed metadata path could therefore request an unrelated same-origin resource.

Repair committed directly to `main`:
- `27d394057382f6b0d26ab5ded68b9313c35eda50`: restrict detail files to `data/tac-pham/**/*.json` for work records and `data/tac-gia/**/*.json` for author records; reject invalid URL schemes, absolute paths, empty/dot/parent segments, encoded traversal and malformed percent escapes.
- `5ebbb4e7322c71a6f388efcd223a642a78888731`: add tests for unsafe, cross-catalogue and valid nested paths.
- `6b342a0dd3e0998d0906602434ce01cdb4c07d26`: reject a single Windows backslash separator, not only doubled separators.
- `8f2097c14e3ce0daae0862444d6ff05efa7d107e`: cover the single-backslash case in regression tests.

Validation:
- Existing catalogue records use the expected `tac-pham/` and `tac-gia/` relative paths; nested work paths remain supported.
- DataHub/RAG Node regression tests must pass in Validate Runtime before marking this repair verified.

## Hán–Việt IndexedDB normalization repair — 2026-12-11

Finding:
- `poetics.js` normalizes Vietnamese queries with `normalizeRouteText()` (for example, “nhân sinh” becomes “nhan sinh”), but `DictionaryDB.importData()` stored the fallback index key using only `toLocaleLowerCase('vi')` (retaining diacritics). `searchPartial()` also compared lowercased stored values directly against accent-stripped queries. The Hán–Việt JSON records do not provide a precomputed `normalized` field, so the fallback path affected the actual imported dictionary.
- Existing IndexedDB rows created by older code may already contain accent-preserving normalized keys, so changing import alone would not repair existing users' local database.

Repair committed directly to `main`:
- `ded7e0fc3f3ecffbe73ebdea9bff46ac40ee55d9`: normalize imported keys and search queries with the shared `normalizeRouteText()`; normalize stored values during partial search; add a cursor fallback in exact lookup to support legacy accent-preserving IndexedDB rows.
- `dc373fc219e757c5d37abc79bf61c247f0c250d6`: add tests for new imports, accent-insensitive exact/partial lookup and legacy IndexedDB values.

Validation:
- Static data inspection confirmed `data/tu-dien/han-viet.json` stores the terms under `hanViet` without a precomputed `normalized` property.
- New Node tests use an isolated in-memory IndexedDB-compatible fixture; runtime CI must still complete before marking them passed.

## Native Mộc evidence normalization — preserve authorship and collection metadata — 2026-12-11

Findings:
- `normalizeRecord()` in `js/runtime/moc-core.js` discarded `authors`, `authorId` and `recordType` while flattening DataHub evidence. Downstream `formatWorkAttribution()` therefore could not reliably distinguish co-authored records, legacy authorId-only links or collection records.
- `ReasoningEngine.evaluate()` compared all evidence as individual works. A collection with a populated/verified author field could incorrectly participate in same-author, same-era and shared-genre relations.

Repairs committed directly to `main`:
- `59debf631da236b59e0092ea99e33d1a9b8671af`: preserve `authors`, `authorId` and `recordType` in normalized native evidence; describe collections as topic/collection records rather than a single-author work.
- `90593c83a84846da0f444e9efb6fd869ae57dfa5`: add tests for co-authored names, legacy authorId caveats and collection labels.
- `80b84b4142a1653035e37e4ce818944b5d853b95`: exclude collection records from work-level author/era/genre relation claims.
- `b9ca0624166e1e3572a7db6c65ad3bb122a82d5b`: add regression coverage that a collection cannot establish a shared single-author relationship.

Validation:
- Source-level trace confirms the normalized fields now reach `formatWorkAttribution()`; collections are excluded from work-level comparison metadata.
- Native runtime Actions remain pending for this latest batch; no CI pass is claimed.

## Native RAG resolver sync/async compatibility repair — 2026-12-11

Finding:
- `RagEngine.retrieve()` called `.catch()` directly on the result of `invokeDataHub('resolveIdFromQuery', ...)`. The direct compatibility path calls `DataHub.resolveIdFromQuery()`, which is synchronous and returns an object or `null`, not a Promise. Therefore a normal direct RAG lookup could throw `TypeError: ...catch is not a function` before falling back to DataHub search. The production Mộc gateway may be asynchronous, so both return types must be supported.

Repair committed directly to `main`:
- `92208cfe393791ecba732731dc7cde81e0824f52`: wrap the resolver call in `try { await ... } catch { ... }`, supporting synchronous values and Promises while retaining the fallback-to-search behavior on resolver errors.
- `b36402d63ce0095b48dc9f3ee73d499c1cb2a53d`: add a regression test with a synchronous resolver returning `null` and assert that search fallback retrieves the record.

Validation:
- Confirmed directly from `js/network/data-hub.js` that `resolveIdFromQuery()` is synchronous; `getDetail()` is asynchronous.
- Runtime tests are pending; no pass is claimed.

## Mộc literary capability attribution and character lookup audit — 2026-12-11

Findings:
1. `LiteratureCapability.authorshipLabel()` read the raw `author` field and returned `Tác giả <name>` even for explicitly unverified or disputed attributions. The unverified-author test previously encoded that unsafe wording.
2. `CharacterCapability._synthesizeCharacterInfo()` described every eligible work as a work “của <author>”, despite eligibility allowing disputed/unverified authorship records.
3. Character mention fallback searched normalized, accent-stripped text and used that normalized phrase as the display name, so Vietnamese names could be returned without diacritics.
4. Knowledge profile detail wording called every related title a work “của <author>”, although its counted titles include disputed, unverified, collection and collective relations.

Repairs committed directly to `main`:
- `a077f2f9dae6d09ff2cb0eeb32532757742e366d`: use shared `formatWorkAttribution()` and explicit verified-status checks in literature author lookup; legacy records without explicit verification are labelled as profile metadata rather than confirmed authorship.
- `069bd033ed9fae82d25fffdcbaad0604761c57a7`: update the unverified-author regression expectation; verified authors retain the concise `Tác giả <name>.` format.
- `26294b89249d05a84b001e88e2cd064cfce03ff8`: use attribution-policy labels in character answers and details.
- `cab433f31d90f5c2297a7aea7d06076cdd126a5f`: add disputed/unverified character attribution regression cases.
- `bbf34f63f438a7a909e9ae05d593f7be8a301198`: preserve original Vietnamese spelling/diacritics during character-name fallback.
- `64e094ab8a4559f2328edd62006807339290116a`: test character-name diacritic preservation.
- `de32ae0b26690663bb02d2470f451a8797be60a6`: strip question scaffolding (for example “nhân vật”) from the detected character display name.
- `06cb05cd09ee76d1aa370994a3c56149ee39b5b2`: describe knowledge-profile titles as related catalogue entries, not as proven works by the profile author.

Validation:
- Regression tests added/updated in `tests/agent-deepening.test.mjs`.
- Existing history and comparison paths were inspected: history derives authors from works only when `isVerifiedSingleAuthorAttribution()` is true; comparison synthesis already applies the same policy.
- Runtime workflow must complete before these changes are marked CI-verified.

## Mộc comparison capability — unique-work counting and wording — 2026-12-11

Findings:
- `ComparisonCapability.findCommonThread()` counted every result entry and every repeated mood/genre value. Duplicate results or duplicate metadata values could inflate frequencies and produce misleading ratios such as counts exceeding the number of works.
- The shared-value formatter already prefixes descriptions with “Tất cả tác phẩm cùng”; the genre description also began with “cùng thuộc”, producing the duplicated phrase “cùng cùng thuộc thể loại”.

Repairs committed directly to `main`:
- `941863f472d1fbba47c6c2dc58308ff9a20c8734`: deduplicate recommendation records by ID and count each normalized mood/genre value at most once per work.
- `81a7de2476fcb72abb41dd965ac3305119eb782f`: add regression coverage for duplicate work results and repeated metadata values.
- `27527432032988001e7a439a0fcdd0a37267d300`: remove the duplicate conjunction from the genre summary.
- `a743dcf5f18215bcec26c4d1962293ae0d82e5df`: assert natural Vietnamese summary wording.

Validation:
- Static review confirmed `isRecommendationWork()` rejects explicitly invalid bibliographic/authorship statuses before frequency counting.
- Runtime regression suite has not yet completed for these commits; no pass is claimed.

## Service Worker offline fallback coverage repair — 2026-12-11

Finding:
- The generated static manifest is the normal source for Service Worker precache, but the hard-coded `FALLBACK_ASSETS` list was stale after Mộc's task-adapter/native-skill modules were added. A comparison against the tracked tree found 33 missing JavaScript modules under `js/ai/`, including `answer-format.js`, all nested task adapters and all three native skills. If the static manifest could not be fetched during install, the fallback cache would omit those modules.

Repair committed directly to `main`:
- `f1bde12df102ad384ff5f90e8141484f8529a496`: add all 33 missing nested AI modules to the Service Worker fallback asset list.
- `92be4ea79a30c1e325622d653b0cb497ba5c9453`: add a regression test comparing the fallback list with every tracked AI JavaScript module.
- `7305c6b349e0a8797c02cdef55b5f805f2856fef`: make the fallback coverage test use portable filesystem path handling.
- `4a1b77f20d6038507e54a1f10f97e77f5c17376a`: correct the static fallback-array parser regex in the test.

Validation:
- Static tree comparison before repair: 69 AI JavaScript files, 33 absent from the previous fallback list.
- The test now enumerates `js/ai/**/*.js` from the checked-out repository and asserts no module is missing from `FALLBACK_ASSETS`.
- Service Worker/runtime workflows are pending for this batch; no test pass is claimed yet.

## Public UI accessibility audit — navigation and modal semantics — 2026-12-11

Findings:
- The clickable `.nav-brand` was a `div` with an inline click handler, so it was not natively keyboard-operable or exposed as a button.
- The main navigation declared `menubar` / `menuitem` roles without implementing the composite-widget keyboard interaction expected for an ARIA menubar. It is ordinary site navigation and should retain native semantics instead.
- The settings and custom dialogs had visible headings but no explicit accessible-name association; the custom fate modal was a plain `div` without dialog semantics.

Repairs committed directly to `main`:
- `0c9588d3b1fb2ca0ddc7a64ded0401a909a42eb4`: replace the clickable brand `div` with a native `button`, remove unsupported menubar/menuitem roles.
- `cabe5ccdaf8c9bd9eee6ee3825c000440f32ba01`: reset native button appearance while preserving the existing brand styling.
- `6f4ab3185332ff5dfcee4f100b25cbd23d163e5f`: browser regression asserts native button semantics and keyboard focus.
- `f85ce8c5f9eb480f1b09b30b37e8101aee697d65`: associate settings/custom dialogs with their headings and expose the fate modal as an accessible modal dialog.
- `eab2c5bb95a1a6d1e25cd9643f8e7e843382e88c`: browser regression asserts dialog naming and modal semantics.

Review:
- Read `index.html` and all five application CSS files; inspected navigation and responsive rules and the browser smoke test's Axe integration.
- Existing user-facing content and requested Ngọc Thanh button styling were preserved.

Validation:
- Browser E2E, runtime, data and deployment workflows were triggered by the UI commits; at checkpoint update time, the latest relevant runs were queued/in progress. No browser accessibility pass is claimed until the matching run completes and its report is inspected.

## OM-0 preflight repository-root correction — 2026-12-11

Finding:
- `moc/native/om0/model/om0_preflight.py` defaulted `--repo-root` to `Path(__file__).resolve().parents[3]`. Given the module path depth, that resolves to the `moc/` directory, not the repository root. Disk-capacity reporting therefore measured the wrong directory's filesystem mount in environments where `moc/` is mounted separately.

Repair committed directly to `main`:
- `07c9fee3fc2b97c58d51456de545915bcadb76a2`: define `DEFAULT_REPO_ROOT` using `parents[4]` and use it as the CLI default.
- `f944ad07733f3808de047316930bfcd8785bbc48`: add a regression assertion that the default resolves to the repository root.

Review notes:
- Read the complete OM-0 preflight, worker, CLI facade, model and teacher-data pipeline modules, plus the current CLI path-safety and teacher-data validation tests; reviewed the training corpus/checkpoint validation, training/resume, evaluation and model-generation paths.
- The corpus manifest requires explicit training permission, provenance review, privacy approval, exact file inventory, file sizes and Git-blob hashes. Approved teacher JSONL rows require human review and native-checkpoint provenance. No change was made to those policy gates.
- The full OM-0 model/training implementation review continues; no claim of a trained/installed checkpoint is made.

Validation:
- OM-0 path-safety regression test added. The Validate Runtime workflow is queued for the current code; no CI pass is claimed until its test logs finish.

## Python tooling audit — recursive detail coverage and safe metadata paths — 2026-12-11

Findings:
1. `tools/normalize_all.py` used `directory.glob("*.json")`, which only visits direct children. The live Git tree has 118 active work-detail JSON files under nested genre directories and zero at the root of `data/tac-pham/`; the previous validator therefore inspected none of the work details. The author catalogue's 82 detail files are at the root and were discovered.
2. `tools/update_manifests.py::build_js_ai()` enumerated only the AI root, NLP, validators and top-level capabilities. A comparison with the tracked tree found 69 JavaScript files under `js/ai/`, with 33 nested modules absent from the generated `js_ai` bucket, including agents, task adapters and native skills. The Service Worker consumes this bucket for precache.
3. `tools/enrich_metadata.py` followed catalogue-provided `file` paths without checking that the resolved path remained inside the expected author/work detail directory. This was hardened against parent traversal, absolute paths, Windows separators, wrong catalogue directories and symlink escapes.

Repairs committed directly to `main`:
- `bb9b7a865d31d870573bd291a2f5526edfbadf6c`: recursive active detail discovery; excludes `cho-xac-minh` and `phan-loai` from the structural audit.
- `c96b20cdd3ed8e9b70e83af0773a1dd3dac25698`: regression tests for nested active details, excluded archives and missing directories.
- `7caf6cbb8f52b1f0bcadbaf504b07eaca2bac52a`: recursively enumerate all JavaScript modules under `js/ai/` for the Service Worker precache bucket.
- `e6e7b31095c1634d67f2ff11e9840282edd15890`: regression test verifies full AI-module coverage, including agents, nested task adapters and native skills.
- `377092b6d7d72a7c151b7186adaa063abc0447d1`: constrain metadata hydration to the expected catalogue subtree and reject unsafe paths.
- `a3046454de5a53d50c019f599d08a4b2dd348d70`: regression tests for safe relative paths, traversal, absolute paths, wrong catalogue paths, missing files and symlink escape.
- `2cd32cec3b2ff6d8e0b7b05a9044e56931618b0b`: explicitly reject Windows backslash separators.
- `58d9738730c3a5324190ac7b29c9ff271a611c5e`: run the focused Python tooling tests in Validate Data.
- `21281ba95432d394ac75bd92ce3e779d94f25871`: restrict the Validate Data unit-test discovery to the three focused tooling test files, avoiding unrelated OM-0 tests.
- `108b144224c07c43ccd5f27d59ecfeee84eb20d0`: add manifest workflow regression guards for nested agents, task adapters and native skills.

Validation status:
- Static Git-tree inspection: 118/118 active work JSON detail files are nested; this confirms why the old top-level-only glob was incomplete.
- Static AI-module comparison: 69 tracked `js/ai/**/*.js` modules, 33 absent from the previous manifest coverage; the generator now scans recursively.
- Focused Python tests and CI were triggered on the updated main branch. At checkpoint update time, Validate Data and Validate Runtime were queued, and the Auto Update Manifests run was cancelled/superseded; do not claim test or workflow success yet.
- The next run must verify generated `static-assets.json` includes every tracked `js/ai/**/*.js` path and that the three Python unit-test files pass.

Remaining Python review:
- Continue complete review of `tools/build_data_map.py`, `tools/build_repository_map.py`, `tools/split_authors.py`, `tools/split_works.py`, and all OM-0 Python model/training files.
- Review each workflow's trigger, permissions, concurrency, write operations, and failure handling.
- Repository-wide audit remains incomplete.

## Project version alignment repair — 2026-12-11

Finding:
- The repository root `VERSION` and PWA `manifest.json` already declared `0.0.0`, but Mộc's public `AI_VERSION` still declared `6.0.0`; diagnostic labels still showed `v6.0.0`; the knowledge routing manifest declared both `version` and `appVersion` as `1.3.0`; and the manifest tool header declared `3.0.3`.

Repair committed directly to `main`:
- `67be7ef98ad5c428a47ed6d4ec9e369b905f8496`: align `AI_VERSION` to `0.0.0`.
- `57be6e93f5e686786cd0d6915e45a3e1aa741ea8`: align diagnostic version labels to `0.0.0`.
- `3ef9fb690b38bec1d386e69f9277be6306a1283a`: remove the remaining stale `v6.0.0` diagnostic comment.
- `ab92941c8a64a64a6633844d7d1f663d2f446858`: align knowledge manifest `version` and `appVersion` to `0.0.0`.
- `6b662aba2ef32749def2e7c926548540b6fe5db7`: align the manifest-generation tool's own version label to `0.0.0`.

Scope:
- This aligns project/tool release labels only. `schemaVersion` values, external dependency versions, and version numbers used as test fixtures or historical source identifiers are not release labels and were not rewritten.

Validation:
- Source-level search identified the listed live release-label mismatches; changes were applied directly on `main`.
- Runtime, data-validation and manifest workflows must complete on the resulting code before this batch is considered CI-verified.

## Service Worker activation resilience repair — 2026-12-11

Finding:
- The activation handler awaited optional `navigationPreload.enable()` and all legacy cache deletions with rejecting `Promise.all`. A browser-level preload rejection or one cache deletion failure could abort activation before `clients.claim()`, despite both operations being optional/cleanup work.

Repair committed directly to `main`:
- `cfe771fb4909c52e0b102bfbb3944b5ab3dac095`: catch navigation-preload failures and use `Promise.allSettled` for old-cache deletion, logging failures without blocking activation.
- `7f3cf9c9b7061d4491dbd810ddf4b16b7fb29c37`: add a regression test that simulates both failures and asserts that `clients.claim()` still runs.

Validation:
- Service Worker regression test added. Runtime and browser E2E Actions for code commit `cfe771fb4909c52e0b102bfbb3944b5ab3dac095` were queued when checked; results remain pending.
- This repair does not change cache naming, offline content, or user preferences.

## Empty-catalogue diagnostic repair — 2026-12-11

Finding:
- The author/work audit loops treated a missing or empty `APP_DATA.AUTHOR_DATA` / `APP_DATA.WORKS_DATA` as a successful audit of zero records. This could falsely report a healthy catalogue after a failed or incomplete data bootstrap.

Repair committed directly to `main`:
- `b264378f2f07697e22bc59d6b9b1c05da9bfd235`: report a diagnostic issue when either catalogue is not an array or is empty.
- `5d5961aa96d899ce6e6824c6a763dcbe975c7ad3`: add regression coverage for empty and unloaded catalogues.

Validation:
- Regression tests added. Runtime and browser E2E Actions for the code commit were queued when checked; results remain unverified.
- Existing non-empty catalogue validation remains unchanged.

## Static asset manifest audit coverage repair — 2026-12-11

Finding:
- `data/manifests/static-assets.json` contains 10 array buckets and 230 asset entries. The previous `auditStaticFiles()` hard-coded nine bucket names and silently omitted `data_modules` (41 JavaScript data modules).
- A normalized path comparison against the current recursive Git tree confirmed all 230 manifest entries point to tracked files; the root directory entry `./` is intentionally not a blob.

Repair committed directly to `main`:
- `24bb4e196811f62655c17eaef9a665c946ef2f28`: iterate every manifest bucket dynamically and validate its array shape.
- `cb139c0ee0b9a632a790e26acf18c15f65dbba25`: add a regression test proving `data_modules` entries are checked with HEAD requests.

Validation:
- Static manifest/tree cross-check: 230/230 asset entries resolve to tracked repository files.
- Runtime and browser E2E Actions for code commit `24bb4e196811f62655c17eaef9a665c946ef2f28` were queued when checked; do not mark the tests passed until their logs complete.
- This batch addresses audit coverage only; remaining runtime, UI, offline and data paths still require review.

## Record audit metadata-path repair — 2026-12-11

Finding:
- `auditWorks()` and `auditAuthors()` constructed flat detail paths from record IDs. The current catalogue stores canonical nested paths in each metadata record's `file` field; all 94 work records and 82 author records have a tracked target at that path.
- The old audit path therefore did not match the repository's current data layout. Existing tests masked this because their mocked fetch returned the same response for every URL.

Repair committed directly to `main`:
- `57962d935c1ab3841772f221f272efe615366845`: resolve work/author detail files from the metadata `file` field, require the expected `tac-pham/` or `tac-gia/` directory, reject traversal/absolute/backslash paths, and report invalid metadata without fetching.
- `7e84736500b36263d8a0692480c490acec6ee7db`: regression tests assert the actual nested fetch paths and verify invalid/missing metadata paths are rejected without network access.

Validation:
- Static metadata/tree cross-check: 94/94 work detail paths and 82/82 author detail paths resolve to tracked files.
- Regression tests have been added; GitHub Actions for code commit `57962d935c1ab3841772f221f272efe615366845` were queued when checked. The test commit is `7e84736500b36263d8a0692480c490acec6ee7db`; CI results must be checked before marking this batch validated.
- No claim is made that all audit, runtime, data or repository files have been reviewed. Continue the file-by-file audit and update this checkpoint after each batch.

## Capability and skill duplicate audit — 2026-12-11

Code commits in this batch (directly on `main`):
- `d772cdca302da34da3eae9ab348b360399307c63`: moved the identical random-item selector into the shared `pickRandom()` helper in `js/ai/capabilities/semantics.js`.
- `abe131850262b8fdd027f7761137f37dc5f22052`: removed the duplicate `_pick()` method from `khuc-tan-thuong.js` and reused the shared helper.
- `04832294e8e15e640100208762cb3f90527bd028`: removed the duplicate `_pick()` method from `goi-mo.js` and reused the shared helper.
- `1347c3c74e45dfc1e6b7dfc7376c233d1b77c86e`: added regression tests for empty, invalid and single-item picker inputs.

Structural audit findings:
- The capability registry currently contains 11 canonical capability IDs and the task registry contains 28 canonical tasks.
- The 81 native skills in `js/ai/skills-engine.js` have distinct handler function instances. The DOCX/PDF/PPTX/XLSX entries intentionally use separate task-specific wrapper functions over a shared document-audit core; they are not duplicate handlers.
- Native skill aliases already consolidate the known duplicate source entries into 12 canonical groups. The two research mode names share `evidence-research-workbench`; their modes remain distinct.
- The old quick-comment task names `quick-praise` and `quick-open-depth` resolve to the one canonical `quick-literary-comment` task with different modes.
- `praise-work` and `open-depth` remain separate tasks: their output goals, validations and commentary differ. Their `analyze()` method names are not evidence of duplicate behavior.
- The only byte-for-byte duplicate helper found across the 11 capability modules in this pass was `_pick()`; it is now one shared `pickRandom()` helper. Similar helper names such as `_buildOpening`, `_buildEnding` and fallback builders differ in content or purpose and were not merged.

Naming and compatibility policy:
- Canonical task IDs remain kebab-case and descriptive; old source-path skill names remain compatibility aliases only.
- Existing capability IDs are used by intent routing, task routes, tests and runtime consumers. Renaming all of them in one sweep without a complete consumer migration would introduce breaking routes. No blind mass rename was performed.
- This pass is a structural duplicate audit, not certification that every internal helper or every behavior inside every native skill has undergone full semantic review. The remaining behavior-level review must continue file by file.
- GitHub Actions for commit `1347c3c74e45dfc1e6b7dfc7376c233d1b77c86e` were pending/queued when checked: Auto Update Manifests run `48722682867`, Validate Data run `48722682878`, Validate Văn Hiến native runtime run `48722682918`. No CI pass is claimed.

## Native Skills and OM-0 audit update — 2026-12-11

Code commits in this batch:
- `be258b40a37eece63f4a4aff890a9ae2e7929332`: added `validateNativeSkillRegistry()` to verify skill IDs, handler presence/uniqueness and alias targets.
- `dfb95cc180b80607189bafa6c79875448262d0c3`: corrected alias validation so source-path aliases without a mode remain valid.
- `ebef0da952880807899e678f43cc3b7ad3236a50`: added a regression test for the 81 registered native skills.

Audit findings:
- The current registry contains **81 native skills**. Each registry entry has its own handler; the DOCX/PDF/PPTX/XLSX handlers are distinct task-specific wrappers around a shared document-audit implementation.
- Corrected `interview-evidence-synthesis` to call the imported `synthesizeInterviewEvidence` implementation rather than the broader `runResearchSynthesis` handler.
- OM-0 exposes separate operations for preflight, checkpoint status, training, evaluation, teacher generation, teacher review and teacher summary. Memory search/remember/clear and worker generate/close are also exposed as distinct operations. The assistant factories and conversation-turn loop remain orchestration functions by design.
- This is an audit and registry-validation pass, not proof that every internal helper in every JavaScript/Python file has been decomposed into one-purpose functions. The Python model/training pipeline and all legacy capability bodies still require deeper file-by-file review.
- CI for the latest native-skill test commit is still queued/pending; no pass is claimed.

## Mộc single-task gateway update — 2026-12-11

Code commits in this batch:
- `0a6f63adff76e843e77bbebe79de6a4f16c1eec0`: added explicit `capabilityId` and `methodName` routes for all 29 task modules; registry validation now requires both fields.
- `64844c5dbfb736a0d22fe6b32877ff86c409a681`: added `MocAI.invokeTask()`. It resolves only registered task adapters and passes arguments through `prepareMocCapabilityInvocation` and `executeMocTaskOnce`, retaining the existing allowlist, request context, cancellation and execution ledger. Registered capability-intent dispatch now calls this gateway.
- `30fda54a8c82c7f456853d8639cdc7830c63714a`: corrected the task test's expected ID from `search-literature` to the actual registered ID `search`, and added route/gateway contract checks.

Scope and limitations:
- The 29 task files remain thin adapters over the legacy capability implementation methods. The legacy implementation bodies have not yet all been extracted into physically independent files.
- The current batch routes registered capability intents through the task gateway; non-task pipeline calls and synchronous service calls continue to use the existing capability gateway.
- Native Skills and OM-0 functions have not yet undergone a complete single-responsibility audit or decomposition.
- The new test assertions have been committed, but no test/CI success is claimed until the matching GitHub Actions runs finish and logs are inspected.
- Repository-wide review and full one-task-per-function decomposition remain in progress; this checkpoint does not certify completion.

# Văn Hiến — Repository Review Checkpoint

Updated: 2026-12-11
Branch: `main`
Repository: https://github.com/thandanh83-sys/van_hien

## Current execution state

- **Đợt 1:** Chưa nghiệm thu; các tồn đọng được giữ nguyên theo phạm vi đã xác lập.
- **Đợt 2:** Đang thực hiện — Batch 1–6 đã hoàn thành các nhóm công việc/kiểm thử đã ghi nhận; chưa nghiệm thu toàn đợt. Browser E2E hiện có bằng chứng offline bootstrap thành công trên code checkpoint `8bda5c6304ffc88eb8d48f8b7b6a605be45375fd`.
- **Điều kiện thứ tự:** Đợt 1 vẫn chưa được nghiệm thu. Vì vậy, dù đã tiến hành các công việc Đợt 2 theo chỉ đạo mới nhất, cổng chuyển đợt theo quy trình cố định chưa được xác nhận thông qua nghiệm thu Đợt 1; không được đánh dấu Đợt 2 hoặc Đợt 3 là đã nghiệm thu.
- **Đợt 3:** Chưa bắt đầu; không chuyển sang nghiệm thu trước khi Đợt 2 đáp ứng tiêu chí kết thúc.
- Mọi trạng thái “Đợt 2 chưa bắt đầu” trong các batch lịch sử bên dưới phản ánh thời điểm ghi nhận cũ, không phải trạng thái hiện tại.
Source-code checkpoint before this document update: `8021980a4b235ab17f875f78fe9f93ffbd3e2b95`

## Scope and method

- Enumerated the source-code checkpoint recursively: **391 entries, 365 blobs, 26 trees, `truncated=false`**. This is a file inventory, not proof that every file has been semantically reviewed.
- Reviewed selected complete files in batches, including AI orchestration, RAG/runtime, DataHub/search, input parser, HTML sanitizer, security tests, data-validation tools, manifests and workflows.
- This is an incremental audit. **The contents of every repository file have not yet been individually reviewed.** Do not claim full completion until every tracked file is reviewed and logged.
- All changes are committed directly to `main`. No PRs are created.
- Each batch is committed to preserve a stable resume point.

## Completed batch: agent-output HTML injection

Finding:
- `js/ai/master.js` inserted `analysis.answer`, `praise.commentary`, and `goiMo.commentary` directly into an HTML report.
- Agent/model output or data-derived strings must not be treated as trusted HTML.

Repair:
- Imported the existing `sanitizeHTML` helper from `js/ai/html-sanitizer.js`.
- Sanitized all three dynamic report sections before composing the HTML.
- Added a regression contract test in `tests/resilience-security.test.mjs`.

Files changed:
- `js/ai/master.js`
- `tests/resilience-security.test.mjs`

Repair/test commits:
- `13f6afb9f9d5b6ef12abbb6d35ab1c1b356e445e` — security repair.
- `4afaf2c6c2bcae0f58bfbec1a263b8f9de522ac8` — first regression test attempt; CI caught a syntax error.
- `c0fcb7df8e9384a640449e65229ce3029b79365d` — corrected test syntax; CI then exposed an import-scanner false positive from import-like text in the test.
- `baf4a43e140c8e102260769244d36cd80689859a` — removed the import-like test string.

## Validation at code-review checkpoint

For `baf4a43e140c8e102260769244d36cd80689859a`:
- Runtime CI: success. JavaScript syntax, relative imports, assistant loop, browser Mộc runtime, grounded RAG, routing, search stress tests, DataHub integration, security/resilience, memory, native runtime and capability catalog passed.
- Data validation: success. Python syntax, detail structure, metadata, content audit, data integrity, generated data-system map, data-quality contracts, file coverage/retrieval matrix and map tests passed.
- Earlier intermediate commits had failures from the newly added test. Those failures were corrected; the final SHA above passed both workflows.

## Repository-wide progress

- [x] Enumerate the current Git tree and confirm it is not truncated.
- [x] Inspect key AI orchestration and report-rendering paths.
- [x] Inspect the existing HTML sanitizer.
- [x] Repair dynamic agent-output HTML insertion.
- [x] Review selected AI agents, NLP, search, dialogue, validators and literature-analysis modules in the 2026-12-05 batch.
- [x] Add regression coverage for each confirmed issue in the reviewed batch.
- [x] Pass runtime, data-validation, manifest and deployment workflows for previously validated code batches. Batch 16 workflow results are recorded separately and were pending at the time of this update.
- [ ] Review every remaining JavaScript module, file by file.
- [ ] Review every JSON data file: IDs, schemas, references, duplicates, provenance and verification status.
- [ ] Review Python tools for correctness, determinism and non-destructive behavior.
- [ ] Review every workflow, deployment and offline-cache path.
- [ ] Review CSS, HTML, assets and user-facing content.
- [ ] Compare test coverage with production behavior.
- [ ] Run full CI and verify the deployed site after all audit batches.
- [ ] Update this checkpoint after every batch with reviewed paths, findings, commits and workflow results.


## Completed batch: AI agents, NLP, search, dialogue and evidence validation

Code checkpoint before this checkpoint-document update:
- `65bcae25543c41ca469d0d5cfe7e2851dd19e366`
- Recursive tree: 374 entries / 349 blobs, `truncated=false`.

### Complete source files read in this batch

AI agents:
- `js/ai/agents/analysis.js`
- `js/ai/agents/character.js`
- `js/ai/agents/comparison.js`
- `js/ai/agents/fortune.js`
- `js/ai/agents/history.js`
- `js/ai/agents/index.js`
- `js/ai/agents/poetics.js`
- `js/ai/agents/knowledge.js`
- `js/ai/agents/literature.js`
- `js/ai/agents/translation.js`
- `js/ai/agents/goi-mo.js`
- `js/ai/agents/khuc-tan-thuong.js`

Shared AI/search:
- `js/utils.js`
- `js/ai/core.js`
- `js/ai/dialogue-engine.js`
- `js/ai/identity.js`
- `js/ai/memory-engine.js`
- `js/ai/math-utils.js`
- `js/ai/literary-engine.js`
- `js/ai/nlp-tools.js`
- `js/ai/validators/insight-validator.js`
- `js/ai/contemplative-engine.js`
- `js/search.js`

This is still a partial repository audit; the complete source of every tracked file has not yet been read.

### Confirmed findings and repairs

1. `js/ai/agents/comparison.js`
   - Reject unsupported entity-group combinations instead of treating them as author/work pairs.
   - Require full normalized author-name matches rather than arbitrary substrings.
   - Report proportional overlap correctly (for example, 2/3) instead of incorrectly saying “all”.
   - Split co-author names using comma, semicolon, ampersand, and Vietnamese/English conjunctions.

2. `js/ai/agents/poetics.js`
   - Reject whitespace-only and punctuation-only queries after normalization in both dictionary search and symbol explanation.

3. `js/ai/agents/character.js`
   - Guard malformed input types and empty names.
   - Require phrase-boundary matches to avoid treating short substrings inside unrelated words as character references.

4. `js/ai/agents/history.js`
   - Reject empty normalized era queries so they cannot match every record with a non-empty era.

5. `js/ai/agents/knowledge.js`
   - Guard author/work `aliases` fields with `Array.isArray` before iterating.

6. `js/ai/agents/khuc-tan-thuong.js`
   - Require quotations to be found in the original source.
   - Only inject a core line when the exact normalized line exists in the source; otherwise return an explicit validation failure.

7. `js/ai/agents/literature.js`
   - Guard invalid query and genre types.
   - Normalize genre comparisons and accept genre metadata only as a string or array of strings.
   - Exclude collection records and unverified-attribution works from recommendations.

8. `js/ai/agents/translation.js`
   - Guard malformed input.
   - Return an explicit response for unsupported entity groups instead of returning an empty answer.
   - Handle string, array, or missing genre metadata without calling `.join` on a non-array.

9. `js/ai/core.js`
   - Guard public weighted-match and entity-extraction utilities against malformed text, term arrays and replacement patterns.

10. `js/ai/dialogue-engine.js`
    - Guard null/malformed agent results and malformed metadata before reading fields or building a follow-up.

11. `js/search.js`
    - Skip malformed records when building the index and searching.
    - Handle string-valued tags, moods and aliases safely in semantic fallback instead of calling `.join` on strings.

12. `js/ai/literary-engine.js`
    - Keep fallback core-line excerpts verbatim; removed a synthetic trailing ellipsis that made the selected “quote” impossible to verify against the source.

13. `js/ai/validators/insight-validator.js`
    - Reject malformed insight objects and non-string `content` without throwing.
    - Make batch content previews safe for invalid input types.

14. `js/ai/contemplative-engine.js`
    - Filter out non-string and whitespace-only corpus questions consistently when generating, selecting, listing and counting prompts.

15. `js/ai/nlp-tools.js`
    - Normalize uppercase Vietnamese `Đ` correctly by lowercasing before replacing `đ`.
    - Normalize accented Vietnamese words before stopword checks.
    - Guard non-array stopword inputs and malformed records during vocabulary construction.
    - Correct the `tcs` abbreviation expansion typo from `tuay` to `tuy`.

### Regression coverage added or extended

- `tests/metadata-verification.test.mjs`: comparison, character, dictionary, history, knowledge, literature and translation cases.
- `tests/resilience-security.test.mjs`: source-verified praise quotes, malformed AI text-helper inputs, dialogue results, search metadata fallback and Vietnamese NLP normalization.
- `tests/insight-validator.test.js`: malformed insight content and batch handling.
- `tests/literary-engine.test.js`: source-preserving core-line fallback.
- `tests/contemplative-engine.test.js`: invalid corpus-question filtering and accurate question counts.

### Relevant commits

All listed work was committed directly to `main`; no pull requests were created.

- Comparison: `67cdd560f39266fc7ebeba980f863dc38249b381`, `b5d340fdeb07f826b637900bc069645c010815c9`.
- Input guards and agent fixes: `97df792dc319c5eff209fed637e83995e09e9c89`, `2f7171cac3839297d1402a117fa89c50849daff0`, `6485082e033f4d16305f18f017d6090c4c1fce8d`, `f742b44e6534306e5e083ca27f72763c83763e68`, `0a4d885e768c80637e751bde61533c77b9d732d8`.
- Evidence and language agents: `55dbc30a0d18aef0a33f21288a2e9cece3f578d8`, `cfbcc1e23807d9b337396932c818f75f67773c43`, `9c98449dac65cfaf163c0cf4252da702194d72ed`.
- Core/search/dialogue: `a1c4ad33c26338f7e8e2200a2238475c42dbcc20`, `0c83c0b08b85fc9df63199a8a52c14bd8559bc53`, `e2fb099e84781ae3610ac0bb16e9916b80ba4871`.
- Literary, validation and contemplative: `a921a44c641d7b8e93ec2ff154cdffbc52ee479f`, `c7dfffb6f6016bd3b80a2be8818aa3c220b87838`, `ac8c067fe141577ddc82621b2bd19269a3cf8fc6`, `c8fa4e44bf2a0210cffe8a49c7f8e2c6d2c36c52`, `5b80ff94a9cf9024c7779b8c67f782a6ab84875f`.
- NLP and test corrections: `14d3caeebae0d45f86f98e5f86c9820db471fc62`, `65bcae25543c41ca469d0d5cfe7e2851dd19e366`.

### Latest validation for code checkpoint `65bcae25543c41ca469d0d5cfe7e2851dd19e366`

- Runtime workflow: **success** — all JavaScript syntax/import checks, runtime tests, security/resilience tests, LiteraryEngine, InsightValidator, ContemplativeEngine, memory, GoiMo, native build/CLI and capability-catalog checks passed.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/47495201161
- Data validation workflow: **success**.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/47495201169
- Auto-update manifests workflow: **success**.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/47495201202
- GitHub Pages deployment: **success**.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/47495201158

CI caught one failed assertion on intermediate commit `ee99c454378c75ed959aacceb94d03b9e6aeff82`: the source abbreviation entry still contained `tuay`. The entry was corrected in `65bcae25543c41ca469d0d5cfe7e2851dd19e366`, and the complete runtime workflow passed on that final code checkpoint.


## Resume procedure

1. Fetch the latest `main` SHA; do not assume this checkpoint is still current.
2. Read this file and compare the live repository tree with the progress list.
3. Continue with the next unchecked category. Read complete file contents, not only filenames or snippets.
4. Fix confirmed defects in small batches, add regression tests, and commit each stable batch directly to `main`.
5. Update this checkpoint with completed paths, exact commit SHA, workflow run IDs and conclusions.
6. Never claim all files have been reviewed until every tracked file has been covered.


## Completed batch: search reliability, DataHub validation and UI safety

Code checkpoint before this checkpoint-document update:
- `dbce5614bdfa2c8de539d42be8e9a70b77b39c65`
- Recursive tree: 374 entries / 349 blobs, `truncated=false`.
- All changes in this batch were committed directly to `main`; no PRs were created.

### Files read and reviewed in this batch

Complete source reads:
- `js/search.js`
- `js/main.js`
- `js/router.js`
- `js/ask-dao.js`

Focused source sections reviewed and changed:
- `js/network/data-hub.js`
- `js/render.js`

Regression-test files updated or reviewed for this batch:
- `tests/search-metadata.test.mjs`
- `tests/resilience-security.test.mjs`
- `tests/data-quality-contract.test.mjs`
- `tests/render-metadata.test.mjs`

This is still an incremental audit. The full contents of every repository file have not been individually reviewed.

### Confirmed findings and repairs

1. Search index readiness and concurrent builds — `js/search.js`
   - Search-index construction ran asynchronously in chunks, while the encyclopedia search path could query before construction completed.
   - Added a shared in-flight build promise so concurrent callers await the same build.
   - Made empty datasets settle into a ready state.
   - Made the build entry point return an awaitable result.
   - Encyclopedia search now waits for the index and ignores stale responses after a newer query or category navigation.
   - Hardened index construction, scoring, optional metadata handling and result lookup for malformed records.
   - Added regression tests for concurrent builds, empty datasets and mixed-type metadata.

2. DataHub record and graph validation — `js/network/data-hub.js`
   - ID/name resolution previously assumed all global index records and data fields had valid object/string shapes.
   - Hardened metadata lookup, direct ID resolution, alias matching and malformed-record skipping.
   - Hardened graph construction against missing/non-array catalogues, malformed author/work records and invalid optional genre/mood/tag fields.
   - Hardened semantic filters so invalid metadata values are ignored without discarding valid matches.
   - Added regression tests for malformed index records and graph rows.

3. Accordion detail cancellation — `js/render.js` and `js/network/data-hub.js`
   - Forwarded the caller's `AbortSignal` into detail fetching.
   - Normalized abort errors rather than mutating potentially immutable error objects.
   - Validated malformed detail payloads and invalid content records.
   - Added cancellation and malformed-payload regression tests.

4. Main entry point HTML safety and defensive loading — `js/main.js`
   - Found unescaped quote text and author values inserted into the splash-screen HTML.
   - Escaped both values and filtered malformed quote records before rendering.
   - Escaped poetry-classification form and note values before inserting report HTML.
   - Normalized top-level JSON payloads to the expected array/object shapes before assigning them to application state.
   - Added a catch for failures in the asynchronous background-loading callback while still resolving the loading promise in `finally`.
   - Added regression contracts for quote rendering, data-shape validation and escaped classification metadata.

5. Render helper input validation — `js/render.js`
   - Filtered contemplative prompt entries to valid objects with non-empty string questions.
   - Escaped copy-button labels.
   - Bounded skeleton counts and handled invalid Roman-numeral inputs.
   - Added malformed-input and helper regression tests.

6. Routing and smart-search review
   - Read `js/router.js` and `js/ask-dao.js` in full.
   - No change was made to these two files in this batch; any future edits require a separately confirmed defect and regression test.

### Relevant commits

- Search index concurrency and async search: `bd584d0d25f2f5a93f4ea52db5048933562b6c66`, `5bceb7a8d115f032bc8eda970cba37ae863bd11a`, `88b84b6ce4a24811379049736fc05b2d1e80916a`, `cba80f8d2bd01439f7284148dfb9f2999265ecf9`, `3725ba3976a722e457bef64f7d69eb0194b11496`.
- DataHub validation and graph handling: `166ad35fc54b5684dfb88e6f8fdfd873f18e9c90`, `c73daf7ec81631ce20f0e9eb1310ed87558bcf7d`, `238168c0b37239f6a40d301ab8149f0e5215cd32`, `c11d53a0e4cdce1807bc71efb22cf344f27b9040`.
- Detail cancellation and payload validation: `0720054a2febac0890430f741683618916a510f7`, `70781bc29ff207efdf33fd6f1cfc8ccacbe01c9d`, `06a1b58d1cb07aec28dd653d8d94150bd01cb804`.
- Search test fixture and result lookup corrections: `5ccb870c973e26a8e8880563dd972d90473ca4ae`.
- Main entry point safety/loading: `72beb922c072b9adff9123417a89fdbb7919e347`, `c71ec6205353e754decb52a74d3524b55326eaea`, `985e0746348429d3094f0ae72594d4193d05474a`, `ea62929ed93c50e116b1b26a6a78372688a8d186`, `fa0d9ebf5640b893470d882e91d1b417866009aa`.
- Render helper validation and malformed-entry tests: `14c1e4d962d917c8a987358934917dfb64b380de`, `53332b3de6c214ebb22505acb52e8295065ceafb`, `dbce5614bdfa2c8de539d42be8e9a70b77b39c65`.

### Validation at code checkpoint `dbce5614bdfa2c8de539d42be8e9a70b77b39c65`

- Runtime validation: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47496729967
- Data validation: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47496729962
- A subsequent data validation run for the same SHA: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47496734509
- GitHub Pages deployment: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47496729980

CI caught intermediate test-contract issues during this batch:
- Search regression test exposed an invalid assumption about result lookup and malformed metadata; search lookup and test fixtures were corrected.
- Existing data-quality contract expected the old, weaker quote filter; it was updated to assert the stricter behavior.
- A malformed-title sorting test expectation was corrected to match the comparator's empty-name ordering.
- The final runtime, data and deployment workflows listed above passed on the current code checkpoint.

### Next audit work

- Continue with remaining JavaScript modules not yet individually read.
- Continue the full JSON catalogue audit: IDs, schemas, references, duplicates, provenance and verification status.
- Review Python tools, workflows, service worker/offline caching, HTML/CSS/assets and user-facing content.
- Compare test coverage against production behavior.
- Do not mark the repository-wide audit complete until every tracked file has been reviewed and logged.


## Completed batch: entity extraction, dictionary/offline reliability, diagnostics and network bus

Code checkpoint before this checkpoint-document update:
- `a4dd23545cbfa089932d6b9c342af3e68a3ea179`
- Recursive tree: 374 entries / 349 blobs, `truncated=false`.
- Changes were committed directly to `main`; no PRs were created.

### Complete source files read in this batch

- `js/ai.js`
- `js/ai/input-ai.js`
- `js/ai/output-ai.js`
- `js/ai/work-policy.js`
- `js/ai/nlp/entity-extractor.js`
- `js/ai/nlp/intent-definitions.js`
- `js/ai/nlp/language-signals.js`
- `js/ai/agents/poetics.js`
- `js/network/bus.js`
- `js/network/dictionary-db.js`
- `js/network/index.js`
- `js/offline.js`
- `js/audit.js`
- `tests/work-policy.test.mjs`

Focused sections were also rechecked in `js/ai/agents/character.js`, `js/ai/agents/knowledge.js`, `js/ai/agents/literature.js`, and `js/ai/agents/poetics.js` to compare special-intent detection behavior. The repository-wide review remains incomplete.

### Confirmed findings and repairs

1. Entity extraction — `js/ai/nlp/entity-extractor.js`
   - `extract()` previously assumed a string and could throw on malformed public input.
   - Extracted author names used `meta.data.title` directly, retaining the `Chân Dung Tác Giả:` prefix and diverging from memory-based entity resolution.
   - A truthy but non-string `title` could hide a valid `name`.
   - Now validates inputs and metadata, selects the first valid string title/name, strips the author-profile prefix consistently, and routes extraction through the canonical `resolveEntity()` method.
   - Added regression coverage in `tests/resilience-security.test.mjs`.

2. IndexedDB dictionary — `js/network/dictionary-db.js`
   - `count()` and `clear()` did not reject on request/transaction errors, which could leave callers waiting indefinitely.
   - Partial search assumed all stored `normalized` fields and query arguments were strings.
   - Import could clear existing data before discovering malformed entries.
   - Added a shared database-open promise, IndexedDB capability checks, version-change cleanup, pre-validation before destructive import, safe field normalization, bounded partial-search limits, and explicit request/transaction error propagation.
   - Added regression tests for invalid input and failing transactions.

3. Offline dictionary import — `js/offline.js`
   - A failed Hán Việt IndexedDB import was logged and swallowed. The download could then save the new manifest hash, causing the next update to skip the dictionary permanently.
   - Import failure now fails that file's batch item. The local version marker is not advanced, allowing a later retry.
   - Added a regression test proving that a failed dictionary import does not mark the offline data as current.

4. Full-system diagnosis — `js/audit.js`
   - `runFullDiagnosis()` previously omitted AI pipeline failures from its final error count and could report a healthy system despite failed AI cases.
   - `auditAIPipeline()` now returns both results and failed cases, records initialization failures, and handles malformed `meta` values safely.
   - Added `countDiagnosisErrors()` and included AI failures in the overall diagnosis.
   - Added a regression test for the aggregate error count.

5. Poetics intent detection — `js/ai/agents/poetics.js`
   - The old special detector matched isolated common tokens such as `co`, `y`, and `nghia`. This could classify unrelated questions as symbol/allusion/term requests before the semantic classifier ran.
   - Replaced isolated-token checks with complete normalized phrases.
   - The detector explicitly matches unaccented Vietnamese because `InputAI` passes text through `preprocessText()` before calling special detectors.
   - Added positive and negative regression cases.

6. Network bus request/response and lifecycle — `js/network/bus.js`
   - Subscribers received only `(data, from)`, so they could not obtain the `requestId` needed by `respond()`; the advertised request-response API lacked a usable response path.
   - `ping()` had no built-in responder.
   - `destroy()` cleared pending request timers without resolving their promises.
   - Subscribers now receive a backward-compatible third context argument containing `requestId`, `isRequest`, and `respond()`; PING receives an automatic response; request IDs include the node ID; timeouts and destinations are validated; pending promises resolve with `null` on destroy; and the bus rejects new work after shutdown.
   - Added a fake-BroadcastChannel regression test for request context, PING and shutdown.

### Relevant commits

All changes below were made directly on `main`.

- Entity extraction: `2a901ed06bc2ee0be69a4635c9bec379c44a6caf`.
- Entity extraction regression tests: `8564d5d7df557ae37c3c6ab7570eb4cf559fabc9`.
- IndexedDB hardening: `0e63480ee0ec33b7b0d310afce6095ae2fbe741d`.
- Offline dictionary retry safety: `db4feee15bc3559441580f3bcfcd3a9e52a8ee70`.
- IndexedDB error-cause propagation: `2f5691be450d24a42f84d81a23712094e17bcced`.
- Full-diagnosis AI failure accounting: `9901dcb31027984382473808de50754d5e1300a3`.
- Audit aggregate regression test: `9df89c801174270847df078079df9c4d1a05a5f3`.
- Poetics phrase-specific detector: `4840803936a156f156928e4ea930b8857f361b2c`.
- Poetics unaccented-input correction: `9c511d5037ad1b9c59d05a16e5c59eccadbd48e4`.
- Network bus request/response repair: `92f5690c3affaf5aad4cba15e47aab6724e1f733`.
- Network bus regression tests: `a4dd23545cbfa089932d6b9c342af3e68a3ea179`.

### CI failures found and corrected during this batch

The requirement is to investigate every failed commit workflow and follow it with a corrective commit; intermediate failures are not treated as completion.

- `6affdc5595b7160333e951848e908b688bdb9f28`: runtime tests exposed a Node test-environment issue when replacing `navigator`, and an IndexedDB error assertion that did not preserve the request error. The test environment was corrected in `387eefd415560fc231bb30789d34f56dd00a2e77`; error propagation and the assertion were corrected in `2f5691be450d24a42f84d81a23712094e17bcced`.
- `387eefd415560fc231bb30789d34f56dd00a2e77`: runtime test still failed because the IndexedDB count error handler did not forward the original event error. Corrected in `2f5691be450d24a42f84d81a23712094e17bcced`.
- `d21d984b797445a2ffa7318034d27f18b351b460`: runtime test showed the new Poetics detector used accented phrases although the caller supplies unaccented normalized text. Corrected in `9c511d5037ad1b9c59d05a16e5c59eccadbd48e4`.
- Earlier render test failure at `ba666654cc1db426f7d3cf5317e6474d0693e21a`: test referenced `STATE` after its import was removed. Corrected by the later render test revision ending at `de90f41aa49603aa99ef15eb5db81cd8a5e1f7fd`.

### Validation

- Entity extraction final test checkpoint `8564d5d7df557ae37c3c6ab7570eb4cf559fabc9`: runtime, data validation and deployment succeeded.
  - Runtime: https://github.com/thandanh83-sys/van_hien/actions/runs/47497183795
  - Data: https://github.com/thandanh83-sys/van_hien/actions/runs/47497183730
  - Deploy: https://github.com/thandanh83-sys/van_hien/actions/runs/47497183752
- Dictionary/offline correction `2f5691be450d24a42f84d81a23712094e17bcced`: runtime and data validation succeeded; deployment was superseded by a newer push.
  - Runtime: https://github.com/thandanh83-sys/van_hien/actions/runs/47497365198
  - Data: https://github.com/thandanh83-sys/van_hien/actions/runs/47497365170
  - Manifest update: https://github.com/thandanh83-sys/van_hien/actions/runs/47497365225
- Audit correction `9df89c801174270847df078079df9c4d1a05a5f3`: runtime, data validation and deployment succeeded.
  - Runtime: https://github.com/thandanh83-sys/van_hien/actions/runs/47497437082
  - Data: https://github.com/thandanh83-sys/van_hien/actions/runs/47497437027
  - Deploy: https://github.com/thandanh83-sys/van_hien/actions/runs/47497436956
- Poetics correction `9c511d5037ad1b9c59d05a16e5c59eccadbd48e4`: runtime, data validation, deployment and manifest update all succeeded.
  - Runtime: https://github.com/thandanh83-sys/van_hien/actions/runs/47497527689
  - Data: https://github.com/thandanh83-sys/van_hien/actions/runs/47497527624
  - Deploy: https://github.com/thandanh83-sys/van_hien/actions/runs/47497527621
  - Manifest update: https://github.com/thandanh83-sys/van_hien/actions/runs/47497527612
- Bus repair and regression tests, final code checkpoint `a4dd23545cbfa089932d6b9c342af3e68a3ea179`: runtime, data validation and deployment all succeeded.
  - Runtime: https://github.com/thandanh83-sys/van_hien/actions/runs/47497612618
  - Data: https://github.com/thandanh83-sys/van_hien/actions/runs/47497612620
  - Deploy: https://github.com/thandanh83-sys/van_hien/actions/runs/47497612636

### Remaining repository-wide work

- [ ] Review every remaining JavaScript module and documentation file not yet logged.
- [ ] Review every JSON data file: IDs, schema, references, duplicates, provenance and verification status.
- [ ] Review Python tools and generated-data pipelines.
- [ ] Review all workflows, manifests, service-worker cache and deployment behavior.
- [ ] Review HTML, CSS, assets and user-facing text.
- [ ] Verify browser behavior and offline flows beyond unit/CI coverage.
- [ ] Run the final repository-wide validation and verify the deployed site.
- Do not mark the repository audit complete until every tracked file has been read and recorded.


## Completed batch: configuration prompt validation and network documentation

Code checkpoint before this checkpoint-document update:
- `bf33c9303c7d034ccc52f09be101d28a942528d8`
- Recursive tree: 374 entries / 349 blobs, `truncated=false`.
- All changes were committed directly to `main`; no PRs were created.

### Complete files read

- `js/config.js`
- `js/network/README.md`
- `js/runtime/README.md`
- `data/contemplative-prompts.json`

### Confirmed findings and repairs

1. Contemplative prompt helpers — `js/config.js`
   - `getRandomContemplativeQuestion()` could return malformed non-string values from an invalid prompt list.
   - `isContemplativeReady()` and `listContemplativeDimensions()` counted any non-empty question array, even if it contained no usable question.
   - The helpers now validate the prompts object, dimension records and question strings; dimension names fall back safely to the key.
   - Added regression tests in `tests/resilience-security.test.mjs` covering malformed dimensions, empty lists and mixed-type question arrays.

2. Network architecture documentation — `js/network/README.md`
   - The existing file stopped after the introductory paragraph and did not document the actual `dictionary-db.js` module or the current request-response contract.
   - Replaced the incomplete text with a complete description of DataHub, VDBus, DictionaryDB, the NetworkLayer facade, data flow and runtime requirements.
   - Read `js/runtime/README.md` and `data/contemplative-prompts.json` in full for architecture and schema context; no changes were needed in those two files.

### Relevant commits

- Configuration helper validation: `8f491f48c7fdc2b6c0588caabc762690601f97a8`.
- Prompt helper regression tests: `290c02169e88166c9199fd2f69074c2909100e19`.
- Network documentation completion: `bf33c9303c7d034ccc52f09be101d28a942528d8`.

### Validation

Final code/documentation checkpoint `bf33c9303c7d034ccc52f09be101d28a942528d8`:
- Runtime validation: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47497791978
- Data validation: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47497791969
- GitHub Pages deployment: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47497791985
- Manifest update: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47497791973

### Remaining repository-wide work

- [ ] Continue reviewing remaining repository files, beginning with Python tooling and data-generation scripts.
- [ ] Review every JSON data file: IDs, schema, references, duplicates, provenance and verification status.
- [ ] Review all workflows, manifests, service-worker cache and deployment behavior.
- [ ] Review HTML, CSS, assets and user-facing content.
- [ ] Verify browser behavior and offline flows beyond unit/CI coverage.
- [ ] Run the final repository-wide validation and verify the deployed site.
- Do not mark the repository audit complete until every tracked file has been read and recorded.


## Completed batch: contemplative prompt configuration validation

Code checkpoint:
- `290c02169e88166c9199fd2f69074c2909100e19` (prompt-helper fix and regression tests).
- Follow-up repository documentation commit: `bf33c9303c7d034ccc52f09be101d28a942528d8`.
- Recursive tree at the follow-up commit: 374 entries / 349 blobs, `truncated=false`.
- All changes were committed directly to `main`; no PRs were created.

### Files read and updated

- `js/config.js` — reviewed the complete configuration module and its contemplative prompt helper functions.
- `tests/resilience-security.test.mjs` — reviewed the complete test file and added regression coverage for malformed prompt data.

### Confirmed finding and repair

- The contemplative prompt helpers previously trusted the shape of `APP_DATA.CONTEMPLATIVE_PROMPTS` and the contents of each `questions` array.
- A malformed dimension could make the random-question helper return a non-string value; empty or invalid question entries could also make readiness checks report a usable prompt collection when no valid question existed.
- `getRandomContemplativeQuestion()` now validates the dimension key, collection shape, dimension shape, and filters questions to non-empty strings.
- `isContemplativeReady()` now requires at least one non-empty string question in a valid dimension.
- `listContemplativeDimensions()` now excludes malformed/empty dimensions, counts only valid questions, and safely falls back to the dimension key when its display name is invalid.
- Added tests for valid entries, blank strings, non-string entries, malformed dimensions, unknown keys, invalid input, and collections with no valid questions.

### Commits and validation

- Helper implementation: `8f491f48c7fdc2b6c0588caabc762690601f97a8`.
- Regression tests: `290c02169e88166c9199fd2f69074c2909100e19`.
- Subsequent network architecture documentation commit: `bf33c9303c7d034ccc52f09be101d28a942528d8`.
- On the test commit `290c021...`, runtime and data validation succeeded:
  - Runtime: https://github.com/thandanh83-sys/van_hien/actions/runs/47497774266
  - Data: https://github.com/thandanh83-sys/van_hien/actions/runs/47497774256
  - Deployment run was cancelled because a newer deployment superseded it.
- On the latest verified main commit `bf33c930...`, runtime, data validation, deployment and manifest update all succeeded:
  - Runtime: https://github.com/thandanh83-sys/van_hien/actions/runs/47497791978
  - Data: https://github.com/thandanh83-sys/van_hien/actions/runs/47497791969
  - Deploy: https://github.com/thandanh83-sys/van_hien/actions/runs/47497791985
  - Manifest update: https://github.com/thandanh83-sys/van_hien/actions/runs/47497791973

### Remaining work

- [ ] Continue reading every remaining JavaScript source module and document each complete-file review.
- [ ] Continue the JSON catalogue and provenance audit.
- [ ] Review Python tools, generated-data pipelines, workflows, manifests and service-worker behavior.
- [ ] Review HTML, CSS, assets and user-facing content.
- [ ] Verify browser behavior and offline flows beyond unit/CI coverage.
- [ ] Run final full-repository validation and verify deployment.
- Repository audit is still incomplete; do not describe it as fully reviewed or all defects as resolved.


## Completed batch: analysis-agent input contract and disputed-author attribution

Code checkpoint before this checkpoint-document update:
- `d9168ab3794d4e2c19b250dcb334176412db831c`.
- Recursive tree at the prior checkpoint: 374 entries / 349 blobs, `truncated=false`.
- All source and test changes were committed directly to `main`; no PRs were created.

### Complete source files read in this batch

- `js/ai/agents/analysis.js`
- `js/ai/agents/comparison.js`
- `js/ai/agents/fortune.js`
- `js/ai/literary-engine.js`
- `js/utils.js`
- `js/ai/agents/index.js`

Focused call-site review:
- `js/main.js`: the Bói Thơ render path was checked to verify that bridge text, reflections, praise, suggestions and advice are sanitized before insertion into HTML.
- `js/render.js`: relevant rendering and metadata-handling sections were inspected; the entire file is not yet logged as a complete-file review.
- `tests/resilience-security.test.mjs`: imports and the new regression tests were reviewed.
- `tests/literary-engine.test.js`: selected test sections were inspected; not counted as a complete-file review.

### Confirmed findings and repairs

1. Comparison of author and work — `js/ai/agents/comparison.js`
   - The author/work comparison treated every status except `unverified` as eligible for an affirmative attribution statement.
   - This incorrectly presented records marked `authorshipStatus: "disputed"` as though the author-work relationship were settled.
   - The comparison now handles three cases separately:
     - `unverified`: explicitly says attribution cannot be confirmed.
     - `disputed`: reports traditional attribution only when the record's author field matches, and explicitly says the attribution remains contested; it preserves `attributionNote` as detail.
     - Other statuses: retains the direct record-based comparison behavior.
   - Added regression coverage for disputed and verified author/work pairs.

2. Analysis agent input contract — `js/ai/agents/analysis.js`
   - `analyzeWork()` accepted arrays as work records because arrays have JavaScript type `object`.
   - The `themes` field could be returned as a string, object, or array containing invalid values, despite the documented `string[]` contract.
   - Non-string title/author/description/content values were previously coerced into analysis text by `join()`.
   - The function now rejects array-shaped work records, builds source text only from non-empty strings, normalizes `the_loai` into a filtered string array, and uses fallback commentary when an agent returns a non-string or blank commentary.
   - Removed an unused `normalizeRouteText` import.
   - Added regression tests for malformed objects, arrays, scalar genre values and invalid genre entries.

### Commits

- Disputed authorship handling: `b2d7a35b8c363cae84e39e08789813fb67457b7c`.
- Initial comparison regression test: `c070aa03e0c9e4cb601dc06a29e7e75462a4c6aa`.
- Corrected verified-author test fixture after CI exposed that the fixture paired Nguyễn Du with an Ngô Thừa Ân author record: `bcd2dfccd8c6e8be7ab85f5c2511f29406a720d5`.
- Analysis-agent input normalization: `b46e4fe2f10bd5c85fcf804cc2464ccfc49c4580`.
- Analysis-agent regression tests: `d9168ab3794d4e2c19b250dcb334176412db831c`.

### CI failures and corrections

- Runtime validation for `c070aa03...` failed only in the new verified-attribution test: its test fixture used the Ngô Thừa Ân author record while asserting a Nguyễn Du/Truyện Kiều match. The production comparison logic was not the cause. The fixture was corrected in `bcd2dfcc...`.
- Runtime, data validation and deployment all succeeded on `bcd2dfcc...`:
  - Runtime: https://github.com/thandanh83-sys/van_hien/actions/runs/47498021287
  - Data: https://github.com/thandanh83-sys/van_hien/actions/runs/47498021288
  - Deploy: https://github.com/thandanh83-sys/van_hien/actions/runs/47498021238
- On analysis code commit `b46e4fe2...`, runtime and data validation succeeded:
  - Runtime: https://github.com/thandanh83-sys/van_hien/actions/runs/47498076781
  - Data: https://github.com/thandanh83-sys/van_hien/actions/runs/47498076756
- On final test commit `d9168ab3...`, runtime, data validation and deployment all succeeded:
  - Runtime: https://github.com/thandanh83-sys/van_hien/actions/runs/47498088066
  - Data: https://github.com/thandanh83-sys/van_hien/actions/runs/47498088079
  - Deploy: https://github.com/thandanh83-sys/van_hien/actions/runs/47498088081

### Remaining repository-wide work

- [ ] Continue complete-file review of the remaining JavaScript modules and agents.
- [ ] Review all JSON data files and manifests for schema, IDs, cross-references, duplicate records, provenance and verification state.
- [ ] Review Python validation/build tools and generated-data pipelines.
- [ ] Review workflows, service worker, caching and deployment configuration.
- [ ] Review remaining HTML, CSS, assets and user-facing copy.
- [ ] Inspect browser behavior and offline operation beyond CI/unit coverage.
- [ ] Run final full-repository validation and verify the deployed site.
- The repository-wide audit remains incomplete. Do not state that all files have been read or that all defects have been fixed until the checklist is fully completed.


## Completed batch: evidence-preserving agent validation and translation transparency

Code checkpoint before this checkpoint-document update:
- `9b4f765be4c15a206ba9f61012246a8bdb6a7d9d`.
- Recursive tree: 374 entries / 349 blobs, `truncated=false`.
- All source and test changes were committed directly to `main`; no PRs were created.

### Complete source files read in this batch

- `js/ai/agents/history.js`
- `js/ai/agents/translation.js`
- `js/ai/agents/khuc-tan-thuong.js`
- `js/ai/agents/goi-mo.js`

### Confirmed findings and repairs

1. Evidence validation after filtering — `js/ai/agents/khuc-tan-thuong.js` and `js/ai/agents/goi-mo.js`
   - Both validators removed sentences containing judgmental language, then set `valid` based only on the remaining text length.
   - If the removed sentence contained the only source-verified quote, the validator could still return `valid: true` without any remaining evidence.
   - Both validators now check the remaining quotations against the original source after filtering.
   - If no verified quotation remains but the verified core line is present in the source, the validator re-inserts that escaped core line.
   - If no verified evidence can be retained, the result is rejected with `valid: false`.
   - Added regression tests for both agents, including the no-source-evidence rejection path.

2. Translation transparency — `js/ai/agents/translation.js`
   - Entity translation used a small lookup table and a `[Translated]` placeholder fallback, but the answer label said “Bản dịch tiêu đề tác phẩm” without telling users that the result was simulated.
   - Entity outputs now explicitly say “Gợi ý chuyển ngữ mô phỏng”; the detail text states that it is not a complete or reviewed translation.
   - Author-name output likewise identifies itself as a simulated name rendering, not a translation of the work.
   - Updated the existing metadata verification test and added a regression test for both work and author entity results.

### Commits

- Preserve verified evidence after praise filtering: `505941b1f038bfb30d7199cb7988855e3182126b`.
- Preserve verified evidence after open-depth filtering: `8904af962e031578ea6fadeacd445c84d6d3bb26`.
- Add evidence-retention regression tests: `5d87afb1b0863d78024fb3c87a4e075e45501f7c`.
- Label entity translation output as simulated: `1740bde84904e9f41118487d4a07ee2c6f3b19a3`.
- Add translation transparency regression test: `80abb4468cb25ec94cd23a368e40bf13016f8453`.
- Update existing translation metadata assertion to the new explicit simulation wording: `9b4f765be4c15a206ba9f61012246a8bdb6a7d9d`.

### CI failures and corrections

- On `1740bde8...`, runtime CI exposed an existing test that still expected the old “Bản dịch tiêu đề” wording. The implementation intentionally changed that label to identify the result as simulated; the test was updated to assert the simulation label and disclaimer in `9b4f765b...`.
- Runtime, data validation and deployment all succeeded on final test commit `9b4f765b...`:
  - Runtime: https://github.com/thandanh83-sys/van_hien/actions/runs/47498358807
  - Data: https://github.com/thandanh83-sys/van_hien/actions/runs/47498358729
  - Deploy: https://github.com/thandanh83-sys/van_hien/actions/runs/47498358764
- The evidence-validator regression test checkpoint `5d87afb1...` also passed runtime, data validation and deployment:
  - Runtime: https://github.com/thandanh83-sys/van_hien/actions/runs/47498256271
  - Data: https://github.com/thandanh83-sys/van_hien/actions/runs/47498256259
  - Deploy: https://github.com/thandanh83-sys/van_hien/actions/runs/47498256330

### Remaining repository-wide work

- [ ] Complete the remaining JavaScript agent, runtime, router, search, render and main modules not yet individually read.
- [ ] Review all JSON data files and manifests for schema, IDs, cross-references, duplicate records, provenance and verification state.
- [ ] Review Python validation/build tools and generated-data pipelines.
- [ ] Review workflows, service worker, caching and deployment configuration.
- [ ] Review remaining HTML, CSS, assets and user-facing copy.
- [ ] Inspect browser behavior and offline operation beyond CI/unit coverage.
- [ ] Run final full-repository validation and verify deployment.
- The repository-wide audit remains incomplete. Do not state that all files have been read or that all defects have been fixed until the checklist is fully completed.

## Completed batch: maintenance-guide correction and continued repository review

Snapshot at start of this batch:
- Main code snapshot: `cad515fca6703d1b7970e83b223ced3725884229`.
- Repository tree: 374 entries; recursive tree was complete (`truncated=false`).
- Runtime workflow for the latest reviewed application-code batch: success at `9b4f765be4c15a206ba9f61012246a8bdb6a7d9d`.
- Data validation and GitHub Pages deployment for the subsequent documentation/checkpoint commit `cad515fca6703d1b7970e83b223ced3725884229`: success.

### Files read in this continuation

Complete source reads:
- `js/ai/input-ai.js`
- `js/ai/smart-input-parser.js`
- `js/ai/work-policy.js`
- `js/ai/nlp/entity-extractor.js`
- `js/ai/html-sanitizer.js`
- `js/config.js`

Python/maintenance files read:
- `tools/auto_fill_content.py`
- `tools/enrich_metadata.py`
- `tools/normalize_all.py`
- `tools/split_authors.py`
- `tools/split_works.py`
- `tools/minify_data.py`
- `requirements.txt`

Additional partial inspection:
- `js/ai/output-ai.js`, `js/ai/master.js`, `js/ai/agents/translation.js`, `tests/metadata-verification.test.mjs`, `tools/update_manifests.py`, `tools/build_data_map.py`, and `tools/validate_data.py`.
- Partial inspection is not counted as a complete file review.

### Confirmed documentation defect repaired

- `requirements.txt` instructed maintainers to run `npm test`, but the repository does not declare a `package.json`; its runtime tests are invoked directly with Node.js in `.github/workflows/validate-runtime.yml`.
- Replaced that stale command with the actual Node.js test invocation guidance.
- Direct-to-main commit: `36b0a9ef6489bc521dbbe694e0d1a82a346a9c45`.
- The `Validate Data` and `Deploy to GitHub Pages` workflows for this commit were started; their final conclusions must be recorded after they complete.
- No pull request or auxiliary branch was created.

### CI history note

- A prior runtime run failed because a regression test expected the former translation label `Bản dịch tiêu đề`, while the implementation had been made explicit that the output is a simulated translation suggestion.
- The test expectation was corrected in a subsequent commit. Runtime workflow `47498358807` on `9b4f765be4c15a206ba9f61012246a8bdb6a7d9d` completed successfully, including the verification-aware response tests.
- Do not treat the earlier failed run as the current main status.

### Next steps

- Finish checking the workflows for `36b0a9ef6489bc521dbbe694e0d1a82a346a9c45` and record their final status.
- Continue with the remaining Python tools, workflows, runtime/offline modules, HTML/CSS, assets and all remaining JSON files.
- Continue to mark a file complete only after reading its full current contents from the current main revision.
- Re-fetch main and each target file SHA before every subsequent write.
- This remains a partial audit; not all tracked files have been reviewed.

## Completed batch: Vietnamese diacritic normalization in data tools

Code checkpoint:
- `3472d13651953c01b29c0dfe46309326c5c6fd50`.
- Recursive tree: 374 entries / 350 blobs, `truncated=false`.
- All changes committed directly to `main`; no PR or auxiliary branch was created.

### Complete files read in this batch

- `tools/build_data_map.py` (389 lines)
- `tools/update_manifests.py` (342 lines)
- `tools/validate_data.py` (317 lines)
- `.github/workflows/validate-data.yml`
- `.github/workflows/auto-update-manifests.yml`
- `tests/data-system-map.test.mjs`

### Additional complete files read in this continuation

- `runtime/model/om0_preflight.py`
- `runtime/model/om0_server.py`
- `runtime/model/om0_worker.py`
- `runtime/model/openmind_lm.py`
- `js/runtime/llm-client.js`
- `js/runtime/llm.worker.js`
- `tests/moc-browser-runtime.test.mjs`
- `tests/moc-rag-engine.test.mjs`
- `tests/assistant-runtime.test.mjs`

The two large training/model files `runtime/model/om0_model.py` and `runtime/model/om0_training.py` were only partially inspected in this continuation and are not marked complete.

### Confirmed defect and repair

- Both `tools/build_data_map.py` and `tools/validate_data.py` normalized Vietnamese text by decomposing accents and removing combining marks, but did not map the distinct Vietnamese letter `đ` to `d`.
- This could distort author-name matching and normalized-title duplicate checks.
- Both `norm()` functions now lowercase first and replace `đ` with `d` before filtering non-ASCII letters.
- Added `tests/test_python_normalization.py` with regression assertions for `Đặng Trần Côn`, `đạo`, and consistency between the two helpers.
- Added the Python regression test to `.github/workflows/validate-data.yml`.

### Commit

- `3472d13651953c01b29c0dfe46309326c5c6fd50` — `fix: preserve Vietnamese D stroke in data normalization`.
- Commit changed:
  - `tools/build_data_map.py`
  - `tools/validate_data.py`
  - `tests/test_python_normalization.py` (new)
  - `.github/workflows/validate-data.yml`

### Validation

All workflows for commit `3472d13651953c01b29c0dfe46309326c5c6fd50` completed successfully:

- Native runtime: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47509984936
- Auto Update Manifests: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47509984909
- Validate Data: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47509984906
- GitHub Pages deployment: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47509984894

The Validate Data job explicitly ran and passed the new `Test Vietnamese text normalization helpers` step, followed by all existing data audits and data-system-map tests.

### Review notes and next steps

- The active author/work/genre catalogues were sampled for malformed IDs and title collisions while investigating normalization; the checked catalogues had no malformed IDs and no normalized author-title collisions.
- Continue complete-file review of `runtime/model/om0_model.py` and `runtime/model/om0_training.py`.
- Continue reviewing the remaining runtime, JavaScript, CSS, HTML, workflow and test files.
- Continue the full JSON audit: schema fields, IDs, duplicate records, references, source provenance and verification status.
- Do not mark a file complete unless its full current contents have been read from the current `main` revision.
- Repository-wide review remains incomplete; do not claim every file has been read or every defect resolved.

## Completed batch: browser Mộc Worker protocol validation

Code checkpoint:
- `36e66bc87bb804719f2eba6cd3240fb6135abf1d`.
- All work committed directly to `main`; no PR or auxiliary branch was created.

### Complete files read and reviewed

- `js/runtime/llm.worker.js`
- `tests/moc-browser-runtime.test.mjs`

### Confirmed defect and repair

- The Worker message listener destructured `payload = {}`, which only supplies the default for `undefined`, not explicit `null`.
- A `generate` message with `payload: null` therefore threw synchronously while reading `payload.instruction`, outside the Promise error handler. The caller received no protocol error response.
- The listener now accepts only a non-null, non-array object as the payload and otherwise uses an empty object.
- The generation handler now rejects missing, non-string or whitespace-only instructions with the stable `MOC_INVALID_REQUEST` code before checking model readiness.
- Added a regression test that executes the Worker message handler in an isolated VM and verifies that both null and missing payloads receive protocol error messages.

### Commit

- `36e66bc87bb804719f2eba6cd3240fb6135abf1d` — `fix: handle malformed browser model worker requests`.
- Files changed:
  - `js/runtime/llm.worker.js`
  - `tests/moc-browser-runtime.test.mjs`

### Validation

All workflows for `36e66bc87bb804719f2eba6cd3240fb6135abf1d` completed successfully:

- Native runtime: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47510102020
- Auto Update Manifests: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47510101987
- Validate Data: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47510101965
- GitHub Pages deployment: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47510101948

The native runtime workflow explicitly passed the browser-local Mộc runtime regression suite, including the new malformed-payload cases.

### Remaining review work

- Finish the full review of `runtime/model/om0_model.py` and `runtime/model/om0_training.py`; these were inspected in sections, but require another line-by-line pass before being marked complete.
- Review the remaining Python teacher-data pipeline, Node runtime, JavaScript runtime, service worker, workflows, UI and test files.
- Continue the complete JSON data audit and verify all references and provenance.
- Repository-wide audit remains incomplete.



## Batch 3 — OM-0 model configuration validation

- Review base: `main` at `15235039fedb0e926a9cdedeefa7e4093d634937`; checkpoint workflows Validate Data and Deploy both completed successfully.
- Files reviewed in this batch: `runtime/model/om0_model.py` (full file), `runtime/model/om0_training.py` (full file), and `.github/workflows/validate-data.yml`.
- Confirmed defect: `ModelConfig.validate()` compared numeric values without first enforcing their declared types. Python treats booleans as integers and allows some floats through equality/range checks; invalid dimensions could therefore pass validation and fail later during tensor/model construction. Numeric hyperparameters also accepted booleans, and non-finite values were not consistently rejected for every field.
- Repair: enforce strict integer types for vocabulary size, context length, model width, layer count, and attention-head count; enforce finite non-boolean numeric types for dropout, RMSNorm epsilon, and RoPE theta; preserve existing range and architecture constraints.
- Regression coverage: new `tests/test_om0_model_validation.py` exercises valid defaults/RoPE-GQA configuration, invalid float/boolean integer fields, invalid optional KV-head count, non-finite numeric values, and numeric ranges.
- CI: `Validate Data` now runs the OM-0 configuration regression suite.
- Direct-to-main implementation commit: `93df30fbe488db70dcd0a23c2c00c939452ac67b`; follow-up cleanup commit: `ae6ba4cb61a279809538cab5e4ada212853ae4a1`.
- CI repair history: initial test runs failed because the script did not add the repository root to Python's import path (`ModuleNotFoundError: runtime`). This was corrected by inserting the repository root into `sys.path`; the corrected commit is `292cf47e9d7a0077d4f8d3647beff5450bcbadae`.
- Final verification for `292cf47e9d7a0077d4f8d3647beff5450bcbadae`: Validate Data `47511039565` — success; Validate Văn Hiến native runtime `47511039642` — success; Deploy to GitHub Pages `47511039623` — success. Earlier failed runs were not hidden; this batch is considered validated only after the corrected commit passed all three workflows.


## Batch 4 — OM-0 worker completion semantics

- Review base: `main` at `e825d6e4c0eed846727d17be989964f7da0c47e5`; Batch 3 checkpoint workflows Validate Data and Deploy both succeeded.
- File reviewed in this batch: `runtime/model/om0_worker.py` (full file), with its protocol consumer `runtime/assistant.mjs` checked for response handling.
- Confirmed defect: every successful worker response reported `finish_reason: "stop"`, including generations that ended because `max_new_tokens` was exhausted. This made the protocol's completion metadata inaccurate.
- Repair: derive the finish reason from the generated token sequence: EOS means `stop`; otherwise generation ended at its token budget and reports `length`.
- Regression coverage: new `tests/test_om0_worker_protocol.py` covers EOS, token-budget exhaustion, and an empty generated sequence. The Validate Data workflow runs this suite.
- Direct-to-main implementation commit: `386f20c4670b8ab8a9decb514fb38ac975e1b060`.
- Final verification for that commit: Validate Data `47511168255` — success; Validate Văn Hiến native runtime `47511168260` — success; Deploy to GitHub Pages `47511168301` — success. The worker regression tests passed in the Validate Data workflow.


## Batch 5 — Local memory schema and configuration validation

- Review base: `main` at `76937368d1959ede631d4d71a29e1905da710359`; the preceding worker-protocol checkpoint's Validate Data and Deploy workflows both succeeded.
- Files reviewed in this batch: complete `runtime/assistant.mjs`, complete `tests/assistant-runtime.test.mjs`, and `.github/workflows/validate-runtime.yml`.
- Confirmed defects: persisted memory records were trusted without validating individual fields, so malformed JSON records (for example, `null` or invalid timestamps) could throw during search; constructor limits and search result limits were not strictly validated and could silently coerce invalid values.
- Repair: validate the memory file envelope and each record before use; validate the path and bounded integer options; require search limits to be integers from 0 through 20; sort validated timestamps numerically.
- Regression tests: invalid store configuration, malformed records, invalid search limits, and retention/character caps were added to `tests/assistant-runtime.test.mjs`. The existing native-runtime workflow already runs this test file.
- Direct-to-main implementation commit: `5794608e4d4dc6f4975915bcbef3a80a42ba57d2`.
- Final verification for that commit: Validate Data `47511641310` — success; Validate Văn Hiến native runtime `47511641330` — success; Deploy to GitHub Pages `47511641323` — success. The assistant memory regression suite passed in the native-runtime workflow.


## Batch 6 — Browser Mộc client protocol validation

- Review base: `main` at `88c757e7a2561f5bd26b54cb18b685ee3765f874`; Batch 5 checkpoint Validate Data and Deploy both succeeded.
- Files reviewed in this batch: complete `js/runtime/llm-client.js`, complete `js/runtime/llm.worker.js`, and complete `tests/moc-browser-runtime.test.mjs`.
- Confirmed defects: an unrecognized Worker response type removed its pending request without resolving or rejecting it, leaving the caller's promise pending indefinitely; null or malformed payloads could also throw during token handling. The public generation method additionally coerced arbitrary non-string inputs into strings.
- Repair: validate Worker message envelopes and payload shapes; reject malformed token/completion events and unsupported response types with `MOC_PROTOCOL_ERROR`; accept only string generation instructions; preserve the existing legacy string-context calling convention.
- Regression coverage: tests exercise null token payloads, unknown protocol events, malformed completion text, and non-string generation input.
- Direct-to-main implementation commit: `87a27b1a742ff274e5f600bb5366f91c75f8f0c2`.
- Final verification for that commit: Validate Data `47511773092` — success; Validate Văn Hiến native runtime `47511773090` — success; Deploy to GitHub Pages `47511773099` — success; Auto Update Manifests `47511773112` — success. The browser-local Mộc protocol regression tests passed in the native-runtime workflow.


## Batch 7 — Native worker cancellation and shutdown lifecycle

- Review base: `main` at `4787e272f7125fa46334f38f52dfd10dd6f6269b`; Batch 6 checkpoint Validate Data and Deploy both succeeded.
- Files reviewed in this batch: complete `runtime/assistant.mjs`, complete `runtime/model/om0_worker.py`, and the native assistant runtime tests.
- Confirmed defects: an AbortSignal was checked only before inference, so aborting after a request began left the caller waiting for the model; the shutdown path attached its exit listener after ending stdin, creating a race if the child exited immediately; write failures could leave pending requests unresolved.
- Repair: attach and clean up per-request abort listeners, reject failed writes, validate worker input availability, observe process exit/close before sending shutdown, and allow a spawn function to be injected for deterministic lifecycle tests.
- Regression coverage: new fake-child tests cover in-flight cancellation, synchronous exit during stdin shutdown, and generation after stdin closure.
- Initial implementation commit: `3719f4ec2cf7aa799e44b714da27fe3f1e2c54b6`. Its first native-runtime run failed because the fake child-process test did not emit an exit event during cleanup; this was a test-harness defect, not a production-code failure.
- Follow-up test correction: `c2b499ee3aaf9e0f984ad04ee8bbcc052fd7286e`; the abort test now terminates its fake child explicitly.
- Final verification for corrected commit `c2b499ee3aaf9e0f984ad04ee8bbcc052fd7286e`: Validate Data `47511944290` — success; Validate Văn Hiến native runtime `47511944313` — success; Deploy to GitHub Pages `47511944314` — success. No failing workflow remains for the corrected commit.


## Batch 8 — RAG dependency and search-result validation

- Review base: `main` at `c5e206c960438024350982f0e57a630b23cd04de`; Batch 7 checkpoint Validate Data and Deploy both succeeded.
- Files reviewed in this batch: complete `js/runtime/rag-engine.js` and complete `tests/moc-rag-engine.test.mjs`.
- Confirmed defects: RAG constructor silently clamped or propagated invalid limits (including fractional and non-finite values); malformed local search results such as `null` or non-array responses could crash retrieval; malformed candidate IDs and data shapes were not rejected consistently.
- Repair: validate injected dependencies and bounded configuration; accept only array search results and valid record IDs/scores; reject array-shaped metadata payloads and non-finite candidate scores.
- Regression coverage: added invalid constructor/dependency cases and malformed local search result cases.
- Direct-to-main implementation commit: `b15024cac149e2c13ecd6eca9d0ad38e5055d1d4`.
- Final verification for that commit: Validate Data `47512060427` — success; Validate Văn Hiến native runtime `47512060447` — success; Deploy to GitHub Pages `47512060431` — success; Auto Update Manifests `47512060426` — success. The new RAG regression tests passed in the native-runtime workflow.


## Batch 9 — DataHub semantic query normalization

- Review base: `main` at `0b8e01219cb1d46a7bd0ff4b90e418373766a024`; Batch 8 checkpoint Validate Data and Deploy both succeeded.
- Files reviewed in this batch: complete `js/network/data-hub.js`, complete `tests/data-hub-detail.test.mjs`, complete `tests/data-hub-metadata.test.mjs`, and `js/utils.js` normalization helpers.
- Confirmed defect: mood, tag, nationality, and author-style queries checked the raw input for non-emptiness but did not check the normalized result. Punctuation-only inputs normalize to an empty string, and JavaScript `includes('')` matches every string, causing broad false-positive results.
- Repair: return an empty result when any of those four normalized query values is empty. Genre lookup already had this guard.
- Regression coverage: added punctuation-only negative cases and valid-query positive cases for all four semantic query methods.
- Direct-to-main implementation commit: `23c44b8e1d0ed2aa1c25d35e6aef122b844457f5`.
- Final verification for that commit: Validate Data `47512174075` — success; Validate Văn Hiến native runtime `47512174103` — success; Deploy to GitHub Pages `47512174078` — success; Auto Update Manifests `47512174288` — success. Semantic-query regression tests passed in the native-runtime workflow.


## Batch 10 — Search, memory, and presentation review (review-only)

- Review base: `main` at `bd18d26ff5582a25ad1276cfad10a8e006de1d38`; Batch 9 checkpoint Validate Data and Deploy both succeeded.
- Fully read in this review pass:
  - `js/search.js`
  - `js/ai/memory-engine.js`
  - `js/ai/math-utils.js`
  - `js/ai/nlp/entity-extractor.js`
  - `js/ai/master.js` (all sections, read in ranges)
  - `js/ai/input-ai.js`
  - `js/ai/html-sanitizer.js`
  - `js/ai/output-ai.js` (all sections, read in ranges)
  - `tests/memory-routing.test.mjs`
  - `tests/search-metadata.test.mjs`
- No additional confirmed defect requiring a code change was established in these fully read source files during this pass. No source files were changed in this review-only batch.
- Partial reads, not marked complete: `tests/search-qa-stress.test.mjs` and `tests/resilience-security.test.mjs`.
- Remaining review work: finish the partial test files; continue through remaining AI agents, network modules, UI modules, styles, HTML, workflows, tools, and the complete JSON/data provenance audit. Repository-wide review remains incomplete.


## Batch 11 — KnowledgeAgent record-shape and genre exploration

- Review base: `main` at `739f337a002b1570002db0ca6f72f1a9c7d27f5e`; Batch 10 review checkpoint Deploy succeeded.
- Files reviewed in this batch: complete `js/ai/agents/knowledge.js`, complete `tests/author-work-routing.test.mjs`, `js/ai/agents/index.js` (reviewed in full), and the genre dictionary data shape.
- Confirmed defects: author profile methods assumed every author record had a string `title` and every detail `content` field was a string; malformed but structurally accepted metadata could throw. `exploreEntity` also dereferenced missing metadata and returned an empty answer for supported genre records despite the agent declaring genre-reading capability.
- Repair: normalize author display names from `title` or `name`; accept only string biography/detail fields; guard missing canonical metadata; support genre records with their description, verification note, and linked catalogue works; return `null` for unsupported groups so another handler can respond.
- Regression coverage: added name-only author records, malformed detail content, missing-index metadata, and genre exploration cases.
- Initial implementation commit: `b44feef8915991f8f14e52824cf4b2486b528e56`. Its first native-runtime run exposed one remaining direct `meta.data.title.replace()` call in `listAuthorWorks()`, which the new name-only metadata regression test correctly caught.
- Follow-up repair: replace that final direct title access with the shared `authorDisplayName()` helper. Corrected commit: `ef62ec2c2e1d68a633c459ec034510352700fb98`.
- Final verification for corrected commit `ef62ec2c2e1d68a633c459ec034510352700fb98`: Validate Data `47512590341` — success; Validate Văn Hiến native runtime `47512590371` — success; Deploy to GitHub Pages `47512590287` — success; Auto Update Manifests `47512590261` — success. The author-work routing regression suite passed after the correction.


## Batch 12 — LiteratureAgent recommendation filter validation

- Review base: `main` at `6b342b3c56a45496a3bdbf041f9320a6ce7a8a40`; Batch 11 corrected-code workflows succeeded, and its checkpoint Deploy succeeded.
- Files reviewed in this batch: complete `js/ai/agents/literature.js`, complete `js/ai/agents/poetics.js`, and the existing author/work routing regression suite.
- Confirmed defect: `LiteratureAgent.recommend("!!!")` normalized the supplied genre to an empty string and silently treated it as an omitted filter, returning arbitrary recommendations.
- Repair: distinguish an omitted/blank optional filter from a non-empty value that normalizes to nothing; reject punctuation-only genre filters with a clear validation result.
- Regression coverage: punctuation-only input is rejected, a valid genre returns only matching works, and omitted genre still permits an unfiltered recommendation.
- Direct-to-main implementation commit: `0d151767525f873407e18a511b3201de6ba6989d`.
- Final verification for that commit: Validate Data `47512763926` — success; Validate Văn Hiến native runtime `47512764010` — success; Deploy to GitHub Pages `47512763932` — success; Auto Update Manifests `47512763952` — success. The recommendation-filter regression tests passed.


## Batch 13 — HistoryAgent era query normalization

- Review base: `main` at `1e929a89378d3bcbf141a8a75f0cca5b0a19572e`; Batch 12 checkpoint Validate Data and Deploy both succeeded.
- Files reviewed in this batch: complete `js/ai/agents/history.js`, complete `js/ai/agents/character.js`, complete `js/ai/agents/comparison.js`, and complete `tests/history-agent.test.mjs`.
- Confirmed defects: `findAuthorsByEra("!!!")` normalized the query to an empty string and matched every non-empty era via `includes("")`; `findWorksByEra` could also include malformed records whose era normalized to an empty string because of the reverse containment check.
- Repair: reject empty normalized author-era queries and ignore records whose era has no searchable letters or digits.
- Regression coverage: added punctuation-only author-era query and malformed era-record cases while preserving valid era matching.
- Direct-to-main implementation commit: `2d0a39e7026ac91e114bce83814d18523ad23b95`.
- Final verification for that commit: Validate Data `47512908065` — success; Validate Văn Hiến native runtime `47512908066` — success; Deploy to GitHub Pages `47512908100` — success; Auto Update Manifests `47512908104` — success. History-agent era regression tests passed.


## Batch 14 — ComparisonAgent relation line formatting

- Review base: `main` at `0089dedc4d430aea6bb69fdf387a0b38574c7848`; Batch 13 checkpoint Validate Data and Deploy both succeeded.
- Files reviewed in this batch: complete `js/ai/agents/comparison.js` and complete `tests/metadata-verification.test.mjs`; also reviewed `fortune.js` and `translation.js`.
- Confirmed defect: the author/work comparison branch appended the two-character sequence `\\n` instead of a line break, so the rendered answer could visibly show a backslash and the letter n.
- Repair: append an actual newline character and add a regression assertion that rejects the literal escape sequence.
- Direct-to-main implementation commit: `f3882678a11a0fe7704093e43a3eb87a3f614f74`.
- Final verification for that commit: Validate Data `47513055289` — success; Validate Văn Hiến native runtime `47513055295` — success; Deploy to GitHub Pages `47513055290` — success; Auto Update Manifests `47513055279` — success. The comparison formatting regression test passed.


## Batch 15 — LiteraryEngine Vietnamese rhyme matching

- Review base: `main` at `bc507e860109f5bd570898102001270c3aab1ac8`; Batch 14 checkpoint Validate Data and Deploy both succeeded.
- Files reviewed in this batch: complete `js/ai/literary-engine.js`, complete `tests/literary-engine.test.js`, complete `js/ai/nlp-tools.js`, and the contemplative/praise agent implementations and tests.
- Confirmed defect: rhyme detection treated any shared final character as a rhyme. This produced false positives such as `sông` and `đường`, which share a final consonant but have different Vietnamese rhyme nuclei.
- Repair: compare a conservatively extracted Vietnamese rhyme portion after removing tone marks while preserving vowel-quality marks; handle common onset spellings and the `qu/gi` orthographic cases. No rhyme is claimed when no vowel nucleus can be extracted.
- Regression coverage: negative shared-coda cases and positive examples across different onsets (`người/cười`, `quạt/mát`, `giếng/tiếng`, `quyết/tuyết`).
- Initial implementation commit: `1beba0524c7160ec7ebeb6d3842f023884db85c6`. Its first native-runtime workflow failed at the JavaScript syntax check because the inserted template literal was over-escaped.
- Follow-up correction: replace the escaped template literal with ordinary string concatenation in the rhyme detail field. Corrected commit: `3b3b6f8b8dee6a6c0469873c713cb76c85b53501`.
- Final verification for corrected commit `3b3b6f8b8dee6a6c0469873c713cb76c85b53501`: Validate Data `47513414522` — success; Validate Văn Hiến native runtime `47513414513` — success; Deploy to GitHub Pages `47513414535` — success; Auto Update Manifests `47513414501` — success. The updated LiteraryEngine test suite passed.

## Batch 16 — Khôi phục trạng thái đóng modal và DOM contract (2026-12-05)

**Base commit:** `4940443e35968e56b711d23741c5bac3c50ddfe1`

**Phạm vi đã sửa**
- `index.html`: gắn ID `fate-close-btn` đúng với listener hiện có; bỏ inline handler trùng và dùng nút type=button có nhãn truy cập.
- `css/reader.css`: lớp phủ Bói Thơ mặc định `display:none` và `pointer-events:none`; chỉ nhận tương tác khi có class `.show`.
- `js/main.js`: đồng bộ selector cài đặt với `#settings-modal`; truy vấn mạng lưới bằng class `.network-nodes` đang tồn tại trong HTML.
- `tests/ui-contract.test.mjs`: thêm kiểm thử hồi quy cho lớp phủ, cài đặt và trạng thái mạng.

**Lý do ưu tiên:** lớp phủ trong suốt mặc định đang có thể chặn thao tác trên toàn trang; selector cài đặt và mạng lưới không khớp HTML nên các chức năng tương ứng không chạy.

**Kiểm tra trước khi ghi commit:** xác nhận các đoạn thay thế tồn tại duy nhất; xác nhận HTML/CSS/JavaScript sau sửa cùng dùng một hợp đồng DOM. GitHub Actions sẽ được kiểm tra trên commit sau khi cập nhật main.

**Còn lại trong nhóm giao diện:** khôi phục ô tìm kiếm, bộ lọc và phân trang của Văn Hiến/Bách Khoa; nối nút Thi Pháp với pipeline; hoàn thiện điều khiển tải offline và update banner. Chưa sửa các phần này trong batch 16.

**Dữ liệu:** đã kiểm kê 218 file trong `data/`; chưa đọc nội dung và chưa sửa file dữ liệu. Nội dung data vẫn để giai đoạn cuối.

## Batch 17 — Khôi phục tìm kiếm, bộ lọc, phân trang và Thi Pháp (2026-12-05)

**Base commit:** `3298a07381a1fb4279c9286de9a4cb5b847db71f`

**Phạm vi đã sửa**
- `index.html`: bổ sung ô tìm kiếm, nút xóa tìm kiếm, thanh lọc loại hình/thể loại, bộ đếm và phân trang cho Văn Hiến; bổ sung tìm kiếm, bộ đếm, bộ lọc nhóm và phân trang cho Bách Khoa; đổi container sang ID `encyclopedia-container`; đồng bộ markup Thi Pháp với pipeline.
- `js/main.js`: nối nút `btn-analyze` với `executePipeline()`; giữ tương thích ID cũ; gắn event delegation cho bộ lọc Bách Khoa.
- `js/render.js`: hỗ trợ nhóm `all` bằng cách hợp nhất bốn nhóm đã có; chỉ chấp nhận các group hợp lệ; cập nhật bộ đếm Bách Khoa.
- `tests/ui-contract.test.mjs`: bổ sung kiểm thử hợp đồng DOM, nhóm lọc và luồng Thi Pháp.

**Lý do ưu tiên:** các module tìm kiếm, render, phân trang và phân tích đã tồn tại nhưng HTML thiếu phần tử đích hoặc dùng ID/group không khớp, khiến tính năng không thể hoạt động từ giao diện.

**Phạm vi chưa xử lý:** luồng tải offline và update banner; lỗi cache Service Worker; các công cụ Python và workflow; tài liệu/asset; kiểm toán nội dung data.

**Dữ liệu:** 218 file đã được kiểm kê theo đường dẫn; chưa đọc nội dung và chưa chỉnh sửa dữ liệu.

### Batch 17.1 — Đưa kiểm thử UI contract vào CI (2026-12-05)

- Rà soát workflow cho thấy `tests/ui-contract.test.mjs` chưa được gọi trong `validate-runtime.yml`; CI trước đó chưa thực thi các kiểm thử mới của batch 16–17.
- Chuẩn hóa lại regex trong ba kiểm thử modal/cài đặt/mạng lưới để kiểm tra khoảng trắng và selector đúng cú pháp.
- Thêm bước chạy `node --test tests/ui-contract.test.mjs` vào workflow.
- Đây là sửa phần kiểm thử/CI, không thay đổi dữ liệu hay chức năng ứng dụng.

## Batch 18A — Sửa tính toàn vẹn cache offline (2026-12-05)

**Base commit:** `e87462c6bb0c4ef4bf6fc66ad331902b9bea06bd`

- `sw.js`: giữ cache tải offline khi activate; dùng cache tải offline làm dự phòng cho JSON; chỉ cache navigation response thành công; cache navigation preload hợp lệ; bỏ qua phần tử manifest sai kiểu; bổ sung các module bắt buộc vào fallback.
- `js/offline.js`: xác minh cache còn tồn tại trước khi bỏ qua file theo hash; trả trạng thái `up-to-date` với đủ trường kết quả.
- `tests/resilience-security.test.mjs`: cập nhật mock Cache API.
- `tests/offline-cache.test.mjs`: kiểm thử cache mất, dữ liệu đã mới nhất và Service Worker fallback.
- `.github/workflows/validate-runtime.yml`: thêm bước chạy kiểm thử offline mới.

**Chưa sửa UI tiến trình tải offline trong batch này.** Chưa sửa file nào trong `data/`.

### Batch 18B — Hoàn thiện giao diện và trạng thái tải offline (2026-12-05)

- `index.html`: bổ sung khu vực tiến trình, nhãn số file, phần trăm, thanh tiến trình có ARIA và nút hủy.
- `css/layouts.css`: bổ sung kiểu hiển thị cho tiến trình và nút hủy.
- `js/main.js`: xử lý trạng thái `up-to-date` riêng để không hiện `NaN/undefined`; cập nhật ARIA; không bật lại nút tải khi batch đang dừng; reset trạng thái khi xóa cache; bổ sung try/finally cho nút tải.
- `tests/offline-cache.test.mjs`: kiểm tra hợp đồng giao diện và hành vi hủy.
- CI chạy bộ kiểm thử offline qua bước đã thêm trong batch 18A.

Không chỉnh sửa file trong `data/`.

## Batch 19 — Hoàn thiện vòng đời cập nhật Service Worker (2026-12-05)

- `index.html`: bỏ đăng ký Service Worker đơn giản, bổ sung ARIA và type cho nút banner.
- `js/main.js`: đăng ký Service Worker tập trung; phát hiện worker đang chờ; hiển thị banner; gửi `SKIP_WAITING` khi người dùng chọn cập nhật; tải lại trang đúng một lần khi controller thay đổi; không tự tải lại ở lần cài đặt đầu.
- `css/layouts.css`: bổ sung trạng thái hiển thị `.show` cho update banner.
- `tests/ui-contract.test.mjs`: kiểm thử luồng updatefound/waiting/SKIP_WAITING/controllerchange.
- Không thay đổi nội dung dữ liệu.

## Batch 20A — Gia cố data-map và Teacher Data Pipeline (2026-12-05)

- `tools/build_data_map.py`: bỏ qua author/genre rows không có ID hợp lệ; không dùng ID rỗng; kiểm tra kiểu parent; kiểm tra kiểu node manifest và đường dẫn revision trước khi xử lý.
- `runtime/model/teacher_data_pipeline.py`: kiểm tra kiểu decision/reviewer/sample IDs; từ chối ID trùng hoặc sai kiểu; làm sạch file tạm khi ghi/thay thế thất bại; xử lý provenance sai kiểu trong thống kê.
- `tests/test_python_tooling.py`: thêm kiểm thử hồi quy cho các trường hợp dữ liệu cấu trúc sai và lỗi atomic replace.
- `.github/workflows/validate-data.yml`: thêm bước chạy bộ kiểm thử mới.

Không sửa dữ liệu hoặc tạo sample mới.

### Batch 20A.1 — Sửa lỗi CI sau batch Python tooling (2026-12-05)

- `tests/test_python_tooling.py`: thêm repository root vào `sys.path` trước khi import package `tools` và `runtime`.
- `tests/site-metadata.test.mjs`: kiểm tra URL đăng ký Service Worker tại `js/main.js`, đúng với nơi hiện đang quản lý vòng đời cập nhật.
- Log CI xác nhận hai lỗi là đường dẫn import của test Python và assertion metadata cũ; đã sửa cả hai.
- Chờ CI chạy lại để xác nhận.

### Batch 20A.2 — Đồng bộ toàn bộ assertion Service Worker metadata (2026-12-05)

- Sửa assertion còn sót trong test `Service Worker cache version matches the registration URL`; cả hai test metadata giờ đều đọc URL đăng ký từ `js/main.js`.
- Test Python đã được cập nhật `sys.path` ở commit trước.
- Chạy lại CI để xác nhận hai lỗi đã được xử lý.

### Batch 20A.3 — Sửa assertion tên trường summary trong kiểm thử (2026-12-05)

- Log CI chỉ ra test dùng nhầm khóa `teachers`; API thực tế của `dataset_summary` trả `teacher_counts`.
- Sửa assertion để khớp hợp đồng trả về hiện có; không thay đổi chức năng runtime.

## Batch 20B — Gia cố bộ kiểm tra dữ liệu trước giai đoạn kiểm toán data (2026-12-05)

- `tools/validate_data.py`: kiểm tra kiểu dữ liệu lồng nhau trước khi tạo set/tra cứu; bảo vệ metadata, node list, schema fields, genre parent/links, prompt questions, quote status, archive status; xác thực đường dẫn offline không thoát khỏi repository và hash SHA-1 đúng định dạng.
- `tests/test_python_tooling.py`: thêm kiểm thử cấu trúc sai có chủ đích cho validator; chỉ dùng fixture tạm, không đọc/ghi nội dung data thật.
- Mục tiêu là validator báo lỗi có kiểm soát thay vì crash bằng `TypeError` hoặc xử lý đường dẫn vượt khỏi repository.

Không chỉnh sửa bất kỳ file nào trong `data/`.

## Batch 21 — Gia cố tokenizer và hợp đồng sinh OM-0 (2026-12-05)

- `runtime/model/om0_model.py`: từ chối Boolean giả dạng token ID; kiểm tra ID nằm trong vocabulary; xử lý rõ special tokens khi decode; kiểm tra batch/sequence, dtype và miền token ở forward; kiểm tra kiểu, miền và tính hữu hạn của tham số generate.
- `tests/test_om0_model_validation.py`: bổ sung hồi quy cho Boolean token IDs, ID vượt vocabulary, special-token decoding, tham số generate không hợp lệ và token đầu vào ngoài miền.
- Không thay đổi trọng số, checkpoint hoặc dữ liệu huấn luyện.

## Batch 22 — Kiểm tra an toàn tham số CLI huấn luyện OM-0 (2026-12-05)

- `runtime/model/openmind_lm.py`: kiểm tra tính hữu hạn và miền của learning rate, gradient clipping, RoPE theta, dropout; xác thực kích thước, số bước, batch, heads; ngăn output ghi đè corpus, manifest, checkpoint hoặc dữ liệu đánh giá.
- `tests/test_om0_model_validation.py`: thêm kiểm thử tham số không hữu hạn, kích thước sai và va chạm đường dẫn đầu ra.
- Không thay đổi dữ liệu hoặc checkpoint.

### Batch 20C — Hoàn thiện kiểm tra kiểu trong data-map builder (2026-12-05)

- `tools/build_data_map.py`: bỏ ID rỗng khỏi record index; kiểm tra nodes là array trước khi lặp; không dùng route ID sai kiểu làm khóa dictionary; giữ unresolved-reference có cấu trúc khi manifest hỏng.
- `tests/test_python_tooling.py`: thêm fixture kiểm thử manifest nodes bị null và route ID dạng array.
- Không sửa nội dung dữ liệu thật.

## Batch 23 — Sửa hủy tác vụ và vòng đời native assistant (2026-12-05)

- `runtime/assistant.mjs`: dọn file tạm nếu ghi/rename memory thất bại; kiểm tra AbortSignal sau memory search và sau generation để không ghi nhớ phản hồi đã bị hủy; xác thực memory search trả array; đóng worker nếu khởi tạo assistant thất bại.
- `tests/assistant-runtime.test.mjs`: thêm kiểm thử hủy trước generation, hủy sau generation và thu hồi worker khi factory khởi tạo lỗi.
- Không thay đổi dữ liệu hay checkpoint mô hình.

## Batch 24 — Gia cố quyền truy cập corpus và tính toàn vẹn checkpoint OM-0 (2026-12-05)

- `runtime/model/om0_training.py`: chặn symlink corpus trỏ ra ngoài thư mục; kiểm tra size/hash manifest; xác thực teacher_id/profile; kiểm tra training metadata, step count, best loss và fingerprint trong checkpoint; ghi checkpoint qua file tạm cùng thư mục rồi atomic replace.
- `tests/test_om0_training_integrity.py`: kiểm thử symlink escape, teacher ID sai kiểu, checkpoint metadata hỏng và lỗi ghi checkpoint không làm mất file cũ.
- `.github/workflows/validate-data.yml`: chạy bộ kiểm thử mới; các fixture chỉ nằm trong thư mục tạm.

Không thay đổi corpus hoặc checkpoint thật.

### Batch 25 — Đồng bộ giới hạn kích thước request của worker (2026-12-05)

- `runtime/model/om0_worker.py`: đưa giới hạn dòng request về đúng 1 MiB như thông báo lỗi.
- `tests/test_om0_worker_protocol.py`: thêm kiểm thử hằng số giới hạn.

### Batch 24.1 — Sửa đường dẫn import của test OM-0 training

- Log CI xác nhận lỗi duy nhất là test mới chưa thêm repository root vào `sys.path`.
- Bổ sung đường dẫn import nhất quán với các test Python khác; không thay đổi runtime.

## Batch 26 — Xóa vùng footer theo yêu cầu (2026-12-05)

- `index.html`: xóa nguyên khối `<footer class="app-footer">...</footer>` đang hiển thị vùng được chỉ trong ảnh.
- `css/layouts.css`: xóa các quy tắc CSS chỉ phục vụ footer và phần responsive tương ứng; giữ nguyên các quy tắc layout khác.
- `tests/ui-contract.test.mjs`: thêm kiểm thử bảo đảm footer không xuất hiện lại.
- Không thêm nội dung thay thế, không thay đổi phần giao diện nào khác và không sửa dữ liệu.

## Batch 27 — Ẩn provenance khỏi câu danh ngôn công khai (2026-12-05)

- `js/main.js`: câu danh ngôn trên trang chủ chỉ còn nội dung câu nói và tác giả; bỏ phần ghép nhãn kiểm chứng, nguồn và ghi chú vào HTML công khai.
- `js/render.js`: bỏ renderer chuyên tạo khối provenance công khai cho câu danh ngôn.
- `css/reader.css`: bỏ CSS chỉ phục vụ khối provenance đã ngừng hiển thị.
- `tests/render-metadata.test.mjs`: thay kiểm thử mong đợi provenance công khai bằng kiểm thử bảo đảm câu danh ngôn chỉ hiển thị câu + tác giả, đồng thời dữ liệu nguồn/trạng thái/ghi chú vẫn tồn tại để tra cứu nội bộ.
- `data/data-danh-ngon.json` không bị sửa. Bộ lọc loại câu có trạng thái `needs-source` vẫn được giữ nguyên.

Không thêm giao diện hay nội dung mới.

## Batch 28 — Đổi màu hai nút trang chủ theo bảng Colorxs (2026-12-05)

- `css/reader.css`: nút “Khám Phá Tuyệt Tác” dùng Aero Blue `#C0E8D5`; nút “Một Bài Thơ Cho Hôm Nay” dùng Parchment `#F1E9D2`. Chỉnh màu hover/viền theo các sắc gần trong cùng bảng màu.
- Giữ nguyên kích thước, padding, kiểu chữ, bo góc, bố cục và hiệu ứng hiện tại.
- `tests/ui-contract.test.mjs`: thêm kiểm thử khóa màu nền và màu hover hai nút.
- Biểu tượng SVG hình dấu đô-la trên nút “Một Bài Thơ Cho Hôm Nay” chưa được thay vì trang Pngtree chỉ định không truy xuất được chi tiết và ảnh tìm kiếm trả về không cùng mã tài nguyên. Không thay bằng ảnh khác.
- Không thay đổi file dữ liệu hoặc các phần giao diện khác.

## Batch 29 — Thay biểu tượng dấu đô-la bằng ảnh loading do người dùng cung cấp (2026-12-05)

- `index.html`: thay SVG dấu đô-la trong nút `btn-daily-poem` bằng `assets/loading-spinner.webp`, chuyển từ ảnh người dùng tải lên sang WebP nền trong suốt.
- `css/reader.css`: giới hạn ảnh ở 28×28 px, `object-fit: contain`, không cho co/tràn khỏi nút; giữ hiệu ứng xoay 180° khi hover/focus.
- `tests/ui-contract.test.mjs`: thêm regression test xác nhận markup, kích thước, hiệu ứng và sự tồn tại của asset WebP.
- Không sửa manifest thủ công; workflow Auto Update Manifests sẽ đăng ký asset mới.
- Không sửa dữ liệu văn học, màu nền, văn bản hoặc bố cục hai nút.

## Batch 30 — Đồng bộ kích thước hai nút trang chủ, giữ nguyên chức năng (2026-12-05)

- `css/reader.css`: hai nút dùng chung kích thước desktop 300×58 px; cùng box sizing, padding và không xuống dòng. Trên màn hình hẹp, cả hai dùng cùng chiều rộng tối đa 320 px, chiều cao 58 px và co theo khung chứa.
- Xóa chênh lệch padding riêng trước đây (nút khám phá 14×32 px, nút bài thơ 13×24 px), nguyên nhân làm hai nút khác kích thước.
- Giữ nguyên màu hai nút, nội dung, ID, biểu tượng `assets/loading-spinner.webp`, hiệu ứng xoay khi hover/focus và mọi handler.
- `index.html`: không sửa markup hoặc hành động của hai nút.
- `js/main.js`: không sửa logic; giữ nút khám phá chuyển sang `heritage` và nút bài thơ gọi Mộc tạo thơ.
- `tests/ui-contract.test.mjs`: thêm regression test khóa kích thước và xác nhận cả hai hành động vẫn được nối.

### Batch 30A — Siết phạm vi selector kiểm thử responsive (2026-12-05)

- Chỉnh test responsive để chọn đúng rule nằm trong media query mobile, không nhầm với rule cơ sở dùng chung.
- Không thay đổi CSS, markup hay chức năng giao diện.

## Completed UI batch: homepage hero action buttons (2026-12-05)

Code checkpoint: `6af774c1f8a821ce114541c226cb1d154acf6b5e`

### Scope and changes

- `css/reader.css`: replaced the separate mint/beige hero-button palettes with one shared white jade-glass style matching the Văn Hiến `.filter-btn` interaction colors.
- Default state: translucent white background, subtle green border, and the main text color.
- Hover, keyboard-focus and pointer-press states: translucent jade background `rgba(139, 184, 168, 0.14)`, jade accent border/text, and the same soft shadow and blur treatment used by the catalogue filters.
- Kept the shared desktop dimensions (300 × 58 px), the mobile sizing rules, and the daily-poem spinner's 28 × 28 px bounds and rotation effect.
- `index.html`: bumped the reader stylesheet query to `v=102` so browsers request the updated CSS.
- `tests/ui-contract.test.mjs`: replaced obsolete mint/beige color assertions with regression checks for the white default state and jade hover/focus/press states; expanded checks for the daily-poem loading, generation, result, author and busy-state flow.

### Functional review

- “Khám Phá Tuyệt Tác” retains its existing `window.switchView('heritage')` action.
- “Một Bài Thơ Cho Hôm Nay” retains its existing click listener, shared Mộc runtime initialization, progress updates, generation, result/author display, error handling and `aria-busy` cleanup.
- `js/main.js` and the action wiring were not changed; the existing function paths were verified before styling changes.

### Validation for code checkpoint `6af774c1f8a821ce114541c226cb1d154acf6b5e`

- Validate Văn Hiến native runtime: success; the UI DOM contract test and runtime test suite completed successfully.
- Validate Data: success.
- Auto Update Manifests: success; no generated manifest change required a follow-up commit.
- Deploy to GitHub Pages: success.
- All changes were committed directly to `main`; no branch or pull request was created.

## Batch 31 — Tách hủy generation theo context RAG/Bói Thơ (2026-12-06)

Code checkpoint:
- `b7f7371939d95a67b1de7edd412977ab46fb42fd`

### Vấn đề

- `MocAI` dùng một `_currentGenId` toàn cục để lọc token.
- Worker cũ đặt `shouldAbort = true` khi nhận bất kỳ generation mới nào trong lúc đang chạy.
- Vì vậy yêu cầu RAG và Bói Thơ dùng chung Worker có thể hủy lẫn nhau; phần văn bản đang stream có nguy cơ bị dừng giữa chừng.

### Thay đổi

- `js/runtime/llm-client.js`:
  - Thêm tham số `context` cho `generate(instruction, onToken, context)`.
  - Duy trì Latest Wins riêng theo từng context.
  - Xếp hàng generation giữa các context khác nhau; không hủy yêu cầu đang chạy chỉ vì một tính năng khác gửi yêu cầu mới.
  - Hủy các generation cùng context cũ và lọc token đã lỗi thời.
- `js/runtime/llm.worker.js`:
  - Nhận thông điệp `cancel` có cả `genId` và `context`.
  - Chỉ đặt cờ hủy khi cả hai giá trị khớp generation hiện hành.
  - Không tự hủy generation đang chạy khi nhận một yêu cầu generate khác; phát `MOC_BUSY` nếu client gửi chồng lệnh ngoài hàng đợi.
- `js/runtime/rag-engine.js`: lời gọi đã truyền context `rag`; giữ nguyên vì trước đây tham số thứ ba chưa được client sử dụng.
- `js/main.js`: lời gọi tạo lời khuyên/Bói Thơ truyền context `fate`.
- `sw.js` và đăng ký Service Worker trong `js/main.js`: đồng bộ cache version/query lên `1.3.8` để làm mới runtime đã cache.

### Kiểm tra

- Đã đọc lại các file sau commit và xác nhận RAG truyền `rag`, Bói Thơ truyền `fate`.
- Validate Văn Hiến native runtime: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47603340860
- Validate Data: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47603365070
- Auto Update Manifests: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47603340900
- Deploy to GitHub Pages: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47603340842
- Pages build and deployment: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47603339856
- CI workflow xác nhận cú pháp/import JavaScript, Python compile/CLI và capability catalog. Repository hiện không có thư mục `tests/`, nên không có kiểm thử hồi quy Node.js riêng được chạy cho lịch xếp hàng.

Không tạo branch hoặc Pull Request. Thay đổi code đã commit trực tiếp lên `main`.


## Batch 32 — Đưa InsightValidator vào cổng hiển thị production (2026-12-06)

Code commit:
- `05d8f0648303f724ace037c59194a8ed94c4937d`

### Vấn đề

- `js/ai/output-ai.js` đã import và gọi `InsightValidator`, nhưng truyền `result.answer` dạng chuỗi trong khi API yêu cầu object `{ content }`.
- Caller chờ `cleanedText`, trong khi validator không có trường này; lỗi bị nuốt trong `catch`, nên nội dung không hợp lệ vẫn có thể được render.
- `js/runtime/rag-engine.js` cũng gọi validator bằng chuỗi và xử lý `cleanedText` không tồn tại.
- `js/ai/master.js` và luồng Bói Thơ trong `js/main.js` hiển thị token trực tiếp trong lúc sinh, trước khi có bất kỳ bước hậu kiểm nào.

### Thay đổi

- `js/ai/validators/insight-validator.js`: mở rộng `validate(insight, originalText, options)` với tùy chọn `checkEvidence`; mặc định vẫn kiểm tra evidence như API cũ.
- `js/ai/output-ai.js`:
  - Thêm `validateAnswerForDisplay()`, gọi validator đúng hợp đồng bằng `{ content }`.
  - Kiểm tra tone và specificity trước khi hiển thị; nếu không hợp lệ hoặc validator lỗi, chặn câu trả lời và hiển thị thông báo trung tính, không dùng trường `cleanedText` không tồn tại.
  - Áp dụng cho cả `answer` và trường `commentary` dùng làm fallback.
  - Tắt riêng kiểm tra evidence tại cổng hiển thị vì renderer không có văn bản nguồn gốc ổn định để đối chiếu. API evidence validation vẫn giữ mặc định bật khi caller cung cấp nguồn.
- `js/runtime/rag-engine.js`: bỏ lời gọi validator sai kiểu và giữ lọc style sơ bộ; kiểm định insight tập trung tại cổng cuối `OutputAI`.
- `js/ai/master.js`: không đưa token RAG chưa kiểm định lên DOM trong lúc sinh.
- `js/main.js`: Bói Thơ giữ token trong bộ đệm và chỉ hiển thị sau khi qua cùng cổng kiểm định.
- `tests/output-validation.test.mjs`: thêm kiểm thử đầu ra hợp lệ, ngôn ngữ phán xét, lời khen sáo rỗng, câu trích dẫn khi không có source text và trường hợp fallback commentary.
- `.github/workflows/validate-runtime.yml`: đưa bộ test hồi quy mới vào CI.

### Kiểm tra

- Validate Văn Hiến native runtime: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47603989411
- Validate Data: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47603989381
- Bước `Run production output validation regression tests`: **success**.
- Kiểm tra cú pháp tất cả JS/MJS, import tương đối, Python compile, native CLI và capability catalog: **success**.

Commit code được ghi trực tiếp lên `main`; không tạo branch hoặc Pull Request.


## Batch 33 — Kết nối History/Character/Translation vào MasterAI (2026-12-06)

Code commits:
- `b93cf7c782581b9c68bedaef0e4b752d968d492d` — định tuyến các capability History, Character và Translation.
- `aad4a00e97c31f022c8c6a03e9092b0cf6e487ac` — sửa lỗi cú pháp hàng đợi runtime phát hiện trong CI và hoàn tất truyền system prompt vào Worker/RAG.

### Vấn đề

- `SmartInputParser` chỉ nhận diện tập intent tĩnh; không đọc các intent do AgentRegistry công bố.
- `MasterAI.internalHandle()` không dispatch các task `find-works-by-era`, `find-authors-by-era`, `get-historical-context`, `get-character-info`, `translate-work`.
- `CharacterAgent.specialDetector` đã đăng ký nhưng không được dùng bởi parser production.
- Nếu chỉ thêm dispatch trong `MasterAI`, `RagEngine.isQuestion()` vẫn có thể lấy các intent này sang nhánh RAG, khiến handler chuyên trách không được gọi từ UI.

### Thay đổi

- `js/ai/smart-input-parser.js`:
  - Đọc `DynamicIntentPatterns` từ AgentRegistry cho năm intent có adapter production.
  - Ưu tiên nhận diện các intent lịch sử, dịch thuật và nhân vật trước bộ từ khóa factoid/deep-query.
  - Gọi `CharacterAgent.specialDetector` để phân biệt một số truy vấn `X là ai?` giữa nhân vật và tác giả.
  - Bóc tách `facetQuery` cho thời kỳ, tên thực thể và yêu cầu dịch.
- `js/ai/agents/history.js`: bổ sung từ khóa nhận diện theo thời kỳ/thế kỷ và các cách hỏi bối cảnh lịch sử.
- `js/ai/master.js`:
  - Thêm adapter `dispatchRegisteredAgentIntent()`.
  - Tìm Agent và method qua `AgentRegistry.findAgentForTask()` / `getMethodName()`, gọi method bằng đúng receiver và chuẩn hóa kết quả.
  - Gọi dispatch chuyên trách trước factoid, pipeline phân tích và fallback tìm kiếm.
  - Nâng `MASTER_VERSION` lên `11.1.0`.
- `js/runtime/rag-engine.js`: để các intent chuyên trách quay về MasterAI dispatch, không đưa nhầm sang RAG/model generation.
- `docs/AI_ROUTING_ARCHITECTURE.md`: cập nhật sơ đồ production routing và vai trò deterministic-agent.
- `tests/master-agent-dispatch.test.mjs`: kiểm thử ba nhóm Agent, các capability lịch sử, Character special detector, registry method contract và bộ lọc RAG.
- `.github/workflows/validate-runtime.yml`: chạy bộ test dispatch mới trong CI.

### Sửa runtime phát hiện trong quá trình CI

- Commit trên `main` trước đó đã để phần thân hàng đợi generation nằm ngoài phương thức `generate()`, làm bước kiểm tra cú pháp JavaScript thất bại.
- `js/runtime/llm-client.js`: khôi phục hàng đợi theo context, Latest Wins trong cùng context và tuần tự hóa giữa các context; giữ tham số `systemPrompt` tùy chọn.
- `js/runtime/llm.worker.js`: nhận system prompt bổ sung có giới hạn kích thước, ghép cùng các quy tắc hệ thống nền và tính token budget trên prompt kết hợp.
- `js/runtime/rag-engine.js`: truyền `buildStyledSystemPrompt()` vào generation RAG thay vì chỉ tạo biến không sử dụng.
- `sw.js` và đăng ký trong `js/main.js`: tăng cache version từ `1.3.8` lên `1.3.9`.

### Phạm vi và lưu ý

- History, Character và Translation vẫn nằm trong registry; không xóa Agent.
- TranslationAgent hiện vẫn dùng bộ dịch mô phỏng, không phải bộ dịch hoàn chỉnh. Kết quả tiếp tục ghi rõ trạng thái mô phỏng; việc nối dispatch không biến nó thành bản dịch đã thẩm định.
- Test dispatch dùng handler stub để xác nhận đúng method và đối số. CI không khởi tạo mô hình Wllama thật, nên không xem đây là kiểm định chất lượng nội dung dịch hoặc generation thực tế.

### Kiểm tra

- Validate Văn Hiến native runtime: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47604618708
  - JavaScript syntax: success.
  - Relative imports: success.
  - Production output validation regression tests: success.
  - MasterAI registered-agent dispatch regression tests: success.
  - Python compile, native CLI và capability catalog: success.
- Validate Data: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47604618715
- Auto Update Manifests: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47604618765
- Deploy to GitHub Pages: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47604618732
- Pages build and deployment: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47604617759

Code được commit trực tiếp trên `main`; không tạo branch hoặc Pull Request.


## Batch 34 — Chạy song song ba Agent trong pipeline đa chiều (2026-12-06)

Code commit:
- `8d455c9b095b2dc13cb6fa52470a7d0f8082dc8e`

### Vấn đề

- `runMultiPerspectivePipeline()` ghi chú rằng ba Agent chạy song song, nhưng thực tế có ba câu lệnh `await` tuần tự.
- Thời gian chờ bị cộng dồn và mỗi Agent chỉ bắt đầu sau khi Agent trước hoàn tất.

### Thay đổi

- `js/ai/master.js`:
  - Thay ba nhánh `try/catch` tuần tự bằng một `Promise.all([...])`.
  - Khởi chạy cùng lúc `AnalysisAgent.analyze(work)`, `KhucTanThuongAgent.analyze(fullText, work.title)` và `GoiMoAgent.analyze(fullText, work.title)`.
  - Mỗi Promise có `.catch()` riêng, giữ nguyên thông báo fallback riêng của từng Agent; lỗi một Agent không làm mất kết quả hai Agent còn lại.
  - Giữ nguyên các comment hiện có theo yêu cầu.
- `tests/master-agent-dispatch.test.mjs`:
  - Thêm test dùng deferred promises để xác nhận cả ba Agent đã được gọi trước khi bất kỳ Agent nào được giải phóng.
  - Ép AnalysisAgent reject và xác nhận fallback của Analysis vẫn được ghép cùng kết quả từ Khúc Tán Thưởng và Lời Gợi Mở.
  - Test nằm trong suite MasterAI dispatch đã được nối vào CI từ Batch 33.

### Kiểm tra

- Validate Văn Hiến native runtime: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47604850050
  - JavaScript syntax: success.
  - MasterAI registered-agent dispatch regression tests (bao gồm test concurrency mới): success.
  - OutputAI regression tests, relative import, Python compile, native CLI và capability catalog: success.
- Validate Data: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47604850038
- Auto Update Manifests: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47604849993
- Deploy to GitHub Pages: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47604850159
- Pages build and deployment: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47604848942

Code được commit trực tiếp trên `main`; không tạo branch hoặc Pull Request.


## Batch 35 — Định tuyến lời chào và cảm ơn vào Hybrid Tier 1 (2026-12-06)

Code commit:
- `2ab669986e7891c4b9c5889a0896ec8e3451e731` — [Route greetings and thanks to hybrid Tier 1](https://github.com/thandanh83-sys/van_hien/commit/2ab669986e7891c4b9c5889a0896ec8e3451e731)

### Vấn đề

- `SmartInputParser` để câu xã giao chưa phân loại ở intent mặc định `search`.
- `RagEngine.isQuestion()` trả `false` cho intent tìm kiếm thông thường, nên `MasterAI.processQuery()` không gọi `askHybrid()`.
- `moc-hybrid.js` đã có greeting/thanks templates ở Tier 1, nhưng các mẫu này không được gọi từ UI vì bị chặn ở bước phân luồng trước đó.
- Mẫu lời chào có `xin chào` nhưng chưa nhận biến thể không dấu `xin chao`.

### Thay đổi

- `js/runtime/rag-engine.js`:
  - Nhận diện lời chào/cảm ơn ở đầu câu trước khi gọi `SmartInputParser.parse()`.
  - Hỗ trợ `xin chào`, `xin chao`, `chào`, `chao`, `hello`, `hi`, `cảm ơn`, `cam on` và `thank`.
  - Dùng ranh giới sau cụm từ để tránh nhận nhầm từ tiếng Việt như “Hiện nay” thành lời chào.
  - Giữ nguyên các ngoại lệ deterministic cho History, Character và Translation.
- `js/ai/moc-hybrid.js`:
  - Bổ sung `xin chao` vào mẫu chào Tier 1 để các biến thể không dấu thực sự nhận được câu trả lời template.
- `tests/master-agent-dispatch.test.mjs`:
  - Kiểm tra tám biến thể lời chào/cảm ơn được chuyển vào Hybrid.
  - Xác nhận `Xin chao Moc` và `Cam on Moc` trả về kết quả từ Tier 1 template.
  - Kiểm tra “Hiện nay văn học Việt Nam” không bị nhận nhầm là lời chào.

### Kiểm tra

- Validate Văn Hiến native runtime: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47605468232
  - JavaScript syntax: success.
  - Relative module imports: success.
  - OutputAI regression tests: success.
  - MasterAI registered-agent dispatch tests (bao gồm kiểm thử greeting/thanks Tier 1 mới): success.
  - Python compile, native model CLI và capability catalog: success.
- Validate Data: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47605468215
- Auto Update Manifests: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47605468189
- Deploy to GitHub Pages: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47605468173

Code được commit trực tiếp trên `main`; không tạo branch hoặc Pull Request.


## Batch 36 — Bảo toàn metadata thực thể qua Hybrid Tier 1/Tier 2 và cache (2026-12-06)

Code commits:
- `ffd6875a00439bc3ca1eae8244b2d7a0152b70be` — triển khai metadata cho kết quả Hybrid và bộ kiểm thử.
- `4b59a1e19d06e232aaaa6f5139d5e824034c3783` — sửa ký tự escape backtick trong template literal.
- `3f7cac491e435f300e0513e51480511e2f100f2b` — loại import trùng được CI phát hiện trong test.

### Vấn đề

- `MemoryEngine.saveTurn()` chỉ lấy thực thể từ `result.meta` và chỉ ghi những phần tử có `id`.
- Các template Tier 1 chủ yếu chỉ trả chuỗi câu trả lời, làm mất ID của tác giả/tác phẩm/thể loại đã tra cứu.
- Các nhánh Agent Tier 2 không đính kèm danh sách tác giả/tác phẩm vào `meta`.
- Cache chỉ lưu chuỗi answer nên khi lấy kết quả từ cache, metadata không thể đi tiếp vào MemoryEngine.
- Luồng RAG Tier 3 cũng đang ghi cache dưới dạng chuỗi, không bảo toàn metadata.

### Thay đổi

- `js/ai/moc-hybrid.js`:
  - Template tra cứu danh nhân trả `answer` cùng bản ghi metadata có `id`.
  - Template liệt kê tác phẩm trả tối đa 10 bản ghi tác phẩm có ID trong `meta`.
  - Template thể loại trả metadata của bản ghi tác phẩm/thực thể được tra cứu.
  - Template xã giao vẫn trả `meta: []` qua chuẩn hóa kết quả.
  - Tier 2 `agent-nationality` trả tối đa 10 tác giả trong `meta`.
  - Tier 2 `agent-works` trả tối đa 10 tác phẩm trong `meta`.
  - Tier 2 `agent-mood` trả tối đa 8 tác phẩm trong `meta`.
  - Chuẩn hóa metadata thành mảng object có `id`, giới hạn 30 phần tử khi ghi cache.
  - Cache lưu cấu trúc `{ answer, meta, tier }`; kết quả cache khôi phục được metadata và giữ thông tin tầng nguồn.
  - Giữ khả năng đọc cache chuỗi cũ trong thời gian tương thích.
  - `callMoc()` ghi cache RAG dưới dạng object có answer, meta và tier 3.
- `tests/master-agent-dispatch.test.mjs`:
  - Thêm test Tier 1 cho mẫu tác giả, danh sách tác phẩm, thể loại; kiểm tra ID được lưu trong `MemoryEngine`.
  - Kiểm tra cache Tier 1 không làm mất metadata.
  - Thêm test Tier 2 cho quốc tịch, danh sách tác phẩm và mood.
  - Dùng localStorage giả lập trong test; khôi phục các hàm DataHub và storage sau mỗi lần chạy.
- Không cần sửa `MemoryEngine`: hợp đồng hiện tại đã nhận `result.meta` là mảng record có ID; lỗi nằm ở các tầng Hybrid không trả đủ metadata.

### Kiểm tra

- Validate Văn Hiến native runtime: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47605765912
  - JavaScript syntax: success.
  - Relative module imports: success.
  - OutputAI regression tests: success.
  - MasterAI registered-agent dispatch tests (bao gồm test metadata Tier 1/Tier 2 và MemoryEngine): success.
  - Python compile, native model CLI và capability catalog: success.
- Validate Data: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47605765924
- Deploy to GitHub Pages: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47605765919

### Ghi chú CI

- CI lần đầu phát hiện ký tự escape thừa trong template literal và sau đó phát hiện import `askHybrid` bị khai báo trùng trong file test.
- Hai lỗi được sửa trực tiếp trên `main`; commit cuối cùng nêu trên đã chạy lại toàn bộ runtime regression suite thành công.
- Workflow Auto Update Manifests không tạo thay đổi manifest cần commit trong đợt này.

Code được commit trực tiếp trên `main`; không tạo branch hoặc Pull Request.


## Batch 37 — Truyền style prompt rút gọn vào luồng Bói Thơ (2026-12-06)

Code commit:
- `91d193a75a14c6b54a503a75d13186378122f7c9` — [Apply compact Văn Đạo style prompt to Bói Thơ](https://github.com/thandanh83-sys/van_hien/commit/91d193a75a14c6b54a503a75d13186378122f7c9)

### Vấn đề

- Luồng Bói Thơ gọi `generateMocAdvice()` để sinh phần “Mộc Chiêm Nghiệm”, nhưng lời gọi `moc.generate()` chỉ truyền context `fate`, chưa truyền system prompt phong cách từ `moc-style.js`.
- Đề xuất trước đó nhắc đến `initSilentReader()`, nhưng rà soát repository hiện tại không tìm thấy hàm hoặc luồng đó; không tự tạo một tính năng chưa có trong mã nguồn.
- RAG đã truyền system prompt đầy đủ; cần một bản gọn hơn cho lời khuyên ngắn để tiết kiệm context.

### Thay đổi

- `js/ai/moc-style.js`:
  - Thêm `buildCompactStyledPrompt()`.
  - Dùng lại ba ví dụ hiện có trong `STYLE_EXAMPLES` (Truyện Kiều, lục bát và lời an ủi) để tránh duy trì bộ ví dụ trùng lặp.
  - Giữ năm nhóm quy tắc: xưng hô, không phán xét, giọng chiêm nghiệm/gợi mở, trả lời ngắn theo prompt lượt hiện tại và không bịa dữ kiện/nguồn/trích dẫn.
  - Ghi rõ đây là system prompt hướng dẫn phong cách, không phải fine-tuning hay thay đổi trọng số mô hình.
- `js/main.js`:
  - Import `buildCompactStyledPrompt()`.
  - Trong `generateMocAdvice()`, truyền prompt rút gọn làm tham số thứ tư của `moc.generate()`.
  - Giữ nguyên context `fate`, bộ đệm token và bước OutputAI validation trước khi hiển thị.
  - Luồng `randomPoem()` hiện gọi `generateMocAdvice()`, vì vậy thay đổi áp dụng vào phần Mộc Chiêm Nghiệm của Bói Thơ.
- `js/runtime/llm-client.js` và `js/runtime/llm.worker.js`: không cần sửa; đã có API bốn tham số, hàng đợi giữ `systemPrompt`, worker ghép prompt bổ sung với quy tắc hệ thống nền và gửi hợp nhất vào system message.
- `sw.js`: tăng cache version lên `v1.4.0`; đăng ký Service Worker trong `js/main.js` cũng dùng `?v=1.4.0`.
- `tests/moc-style-prompt.test.mjs`: kiểm tra nội dung prompt rút gọn, ba ví dụ, lời gọi Bói Thơ truyền tham số thứ tư, luồng randomPoem gọi helper và đường truyền prompt xuyên client/worker.
- `.github/workflows/validate-runtime.yml`: thêm bước chạy bộ test style prompt.

### Kiểm tra

- Validate Văn Hiến native runtime: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47606011681
  - JavaScript syntax: success.
  - Relative module imports: success.
  - OutputAI regression tests: success.
  - MasterAI dispatch regression tests: success.
  - Compact Mộc style prompt regression tests: success.
  - Python compile, native model CLI và capability catalog: success.
- Validate Data: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47606011705
- Auto Update Manifests: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47606011703
- Deploy to GitHub Pages: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47606011720

### Lưu ý về mô hình

- Mô hình nền tiếp tục là Qwen 0.5B Instruct GGUF theo cấu hình hiện tại của worker.
- System prompt và few-shot chỉ định hướng cách phản hồi; không cập nhật trọng số, không phải fine-tuning và không bảo đảm tỷ lệ tuân thủ phong cách cố định.
- Không đưa ra phần trăm chính xác về mức độ bắt chước vì repository chưa có bộ đánh giá định lượng cho tỷ lệ đó.

Code được commit trực tiếp trên `main`; không tạo branch hoặc Pull Request.


## Batch 38 — Chạy toàn bộ JavaScript test và khôi phục KnowledgeAgent graph enrichment (2026-12-06)

Code commits:
- `7212ef79c980e83b674198059e56bda85e1a7978` — bổ sung `KnowledgeAgent.getRelationGraph()`, test hồi quy context provider, thay các bước test riêng lẻ bằng lệnh chạy toàn bộ test và dọn deploy workflow. Lần chạy đầu với `node --test tests/` thất bại do Node.js 22 trả `ERR_UNSUPPORTED_DIR_IMPORT`; chưa có test nào được thực thi.
- `382014f67bbfa7acd0cb350ba617d59e9c212013` — chuyển sang tự tìm file test bằng `find`; CI vẫn thất bại tại bước này do escape shell của biểu thức tìm file chưa chính xác.
- `5d046bb49e4730bf322cb6c23a4568994695799e` — loại nhóm escape shell khỏi biểu thức `find`, tự tìm các file `*.test.js`, `*.test.mjs`, `*.test.cjs` bằng ba lượt tìm riêng và truyền danh sách hợp lệ cho Node Test Runner. Đây là commit có kết quả CI cuối cùng thành công.

### Vấn đề

- `.github/workflows/validate-runtime.yml` chỉ gọi riêng từng file test, vì vậy test mới có thể không được chạy nếu chưa thêm thủ công vào workflow.
- `agent-context-provider.js` gọi `AgentMap['knowledge'].getRelationGraph()`, nhưng KnowledgeAgent chưa triển khai phương thức này; nhánh bổ sung quan hệ luôn bị bỏ qua.
- `deploy.yml` không còn chạy `minify_data.py`, nhưng phần đầu workflow vẫn mô tả bước nén JSON và vẫn cài Python dù không có lệnh Python nào trong deploy job.
- Repository hiện có ba test file trước đợt này; không có `tests/hybrid-rag.test.mjs` tại nhánh `main`.

### Thay đổi

- `js/ai/agents/knowledge.js`:
  - Thêm `getRelationGraph(entityId)`.
  - Từ chối ID không phải chuỗi hoặc chuỗi rỗng.
  - Gọi `DataHub.getGraph()` bên trong KnowledgeAgent, kiểm tra kết quả là object hợp lệ rồi trả về đồ thị.
  - Giữ DataHub là nơi dựng graph; context provider tiếp tục gọi qua Agent như thiết kế ban đầu.
- `tests/agent-context-provider.test.mjs`:
  - Thêm test dùng graph giả lập để xác nhận context provider thực sự gọi KnowledgeAgent.
  - Xác nhận ID thực thể được truyền đúng vào DataHub.
  - Xác nhận tên tác giả và hai tác phẩm liên quan đi vào context.
  - Kiểm tra ID rỗng trả về `null`.
- `.github/workflows/validate-runtime.yml`:
  - Thay các bước chạy test riêng lẻ bằng bước tự động tìm toàn bộ file test JavaScript trong `tests/`.
  - Truyền danh sách file tìm được cho `node --experimental-default-type=module --test`.
  - Nếu không tìm thấy test file, bước CI chủ động thất bại thay vì âm thầm bỏ qua.
  - Dùng `find` và danh sách file thay cho `node --test tests/`, vì Node.js 22 trả `ERR_UNSUPPORTED_DIR_IMPORT` với đường dẫn thư mục này.
- `.github/workflows/deploy.yml`:
  - Cập nhật mô tả workflow thành triển khai trực tiếp, không nén JSON.
  - Xóa bước cài Python, biến `PYTHON_VERSION` và các chú thích cũ nói về `minify_data.py`.
  - Đánh lại số bước deploy từ 1 đến 6; không thay đổi thao tác publish bằng `peaceiris/actions-gh-pages@v4`.

### Kiểm tra

- Validate Văn Hiến native runtime: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47606510899
  - JavaScript syntax: success.
  - Relative imports: success.
  - Toàn bộ test suite: **22 passed, 0 failed**.
  - Python compile, native model CLI và capability catalog: success.
- Validate Data: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47606510863
- Deploy to GitHub Pages: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47606510793

### Phạm vi

- Không sửa nội dung trong `data/`.
- Không thêm dependency ngoài.
- Không tạo branch hoặc Pull Request; code được commit trực tiếp trên `main`.


## Batch 39 — Khôi phục điều hướng desktop/mobile và liên kết CTA trang chủ (2026-12-06)

### Mốc và nguyên nhân đã xác minh

- HEAD trước đợt: `064dc3982c7cd232ce79bd3dfafb3a514c6937c8`.
- `index.html` đã có đúng một `<header id="app-header">`, đủ bốn nút điều hướng và các view tương ứng; `js/main.js` đã gán `window.switchView` và `window.randomPoem`. Không chèn thêm header trùng.
- Trước khi sửa, SHA của `css/layouts.css` và `js/main.js` trên `gh-pages` trùng với `main`; lỗi đã được triển khai lên trang công khai.
- `css/layouts.css`: dấu `}` đóng `@media (max-width: 850px)` xuất hiện ngay sau quy tắc `.container`. Do đó các quy tắc navbar mobile phía sau bị áp dụng toàn cục, khiến `.nav-links` luôn có `opacity: 0` và `pointer-events: none`, còn hamburger bị hiện cả trên desktop.
- `js/main.js`: đã import và export `toggleMobileMenu` nhưng không gắn sự kiện click cho `#mobile-menu-btn`; nút hamburger vì vậy không điều khiển được `.nav-links.show`.

### Thay đổi

1. `css/layouts.css`
   - Đưa dấu đóng media query về cuối nhóm quy tắc responsive.
   - Giữ các quy tắc ẩn/mở `.nav-links`, nút hamburger và cách trình bày nút menu bên trong breakpoint tối đa 850px.
   - Trên màn hình desktop, các liên kết trở lại trạng thái flex hiển thị mặc định; không còn bị áp dụng opacity/pointer-events của menu mobile.

2. `js/main.js`
   - Gắn `click` của `#mobile-menu-btn` vào `toggleMobileMenu` ngay đầu callback DOMContentLoaded, trước tác vụ khởi động bất đồng bộ.
   - Giữ nguyên `window.switchView`, `window.toggleMobileMenu` và `window.randomPoem`.
   - Đổi URL đăng ký Service Worker sang `sw.js?v=1.4.1`.

3. `index.html`
   - Giữ nguyên một header và các nút điều hướng hiện có.
   - Bổ sung `aria-controls="navMenu"` và `aria-expanded="false"` cho hamburger.
   - Tăng app version từ `1.3.1` lên `1.3.2`.
   - Đổi cache key stylesheet layouts và module main để trình duyệt yêu cầu đúng nội dung mới.

4. `sw.js`
   - Tăng `CACHE_VERSION` từ `v1.4.0` lên `v1.4.1`.

5. `tests/navigation-ui.test.mjs`
   - Kiểm tra các quy tắc điều hướng mobile nằm trong đúng media query.
   - Kiểm tra hamburger được gắn sự kiện trước khi khởi động bất đồng bộ.
   - Kiểm tra markup bốn view, CTA trang chủ, các global handler và cache key tài nguyên.

### Code commits

- `9f666229bfc31fc44ffe5619a753f316af48aaff` — Fix responsive navigation CSS scope.
- `62b2f4ffc0023588d698f3404e8cc905bc2909f8` — Wire mobile navigation toggle and refresh worker URL.
- `632e6074a8d3f9af680e72e06583402aafa8531e` — Refresh navigation assets and accessibility state.
- `23c796badfcb00e02466b287b056a40929e4479f` — Bump static cache for navigation recovery.
- `437db6bf1ea09a24b2b765f75998fa099cba0244` — Add navigation UI regression tests.
- `5c08e2abf1a22073f4b08e4a755b1db00eba455e` — Correct navigation UI test selectors after the first runtime run exposed an incorrect test assumption about HTML attribute order.

### Kiểm tra cuối cùng

- Validate Văn Hiến native runtime: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47607274942
  - JavaScript syntax: success.
  - Relative imports: success.
  - All JavaScript regression tests: **25 passed, 0 failed**.
  - Native model compile, CLI và capability catalog: success.
- Validate Data: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47607274998
- Deploy to GitHub Pages: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47607274956
- Sau deploy, đã fetch lại bốn tệp từ `gh-pages`; SHA trùng chính xác với `main`:
  - `css/layouts.css`: `e310e51d2ac00fed96605b02f797e9dbc90c64a8`
  - `js/main.js`: `72752b50a260ef5262dd5b19cff5809ac1f9bd1f`
  - `index.html`: `c89b5b97dad8fe142ae6a82a1547ec7b05845088`
  - `sw.js`: `7a1518ee4494ab8674ec1820739a0cea998ee3a4`
- Runtime lần đầu trên commit thêm test thất bại do bộ kiểm thử mới giả định sai thứ tự thuộc tính HTML; đã sửa assertion và chạy lại thành công ở commit cuối.
- Kiểm tra ở đây gồm mã nguồn, test hồi quy và SHA của bản deploy; chưa chạy thao tác UI thực tế bằng trình duyệt headless.

Tất cả code được commit trực tiếp trên `main`; không tạo branch hoặc Pull Request. Không sửa `data/`.


## Batch 40 — Văn Hiến hiển thị 6 tác phẩm mỗi trang (2026-12-06)

### Yêu cầu

- Tăng số tác phẩm hiển thị trong mỗi trang của mục Văn Hiến từ 5 lên 6.
- Không thay đổi số mục mỗi trang của Đại Bách Khoa và các luồng định tuyến sâu của mục này.

### Thay đổi

1. `js/config.js`
   - Đặt `ITEMS_PER_PAGE = 6` cho Văn Hiến.
   - Tách độc lập `ENCY_ITEMS_PER_PAGE = 5` cho Đại Bách Khoa, không còn alias sang `ITEMS_PER_PAGE`.
   - `js/render.js` đã dùng `ITEMS_PER_PAGE` cho số trang và phép cắt danh sách của Văn Hiến; các phép render Bách Khoa tiếp tục dùng `ENCY_ITEMS_PER_PAGE`.
   - `js/router.js` vẫn tính trang của mục Bách Khoa bằng `ENCY_ITEMS_PER_PAGE`, tránh sai trang khi mở liên kết sâu.

2. `js/main.js` và `sw.js`
   - Tăng URL đăng ký Service Worker và `CACHE_VERSION` từ `v1.4.1` lên `v1.4.2` để làm mới cache của cấu hình mới.

3. `tests/pagination-config.test.mjs`
   - Kiểm tra Văn Hiến bằng 6 và Đại Bách Khoa bằng 5.
   - Kiểm tra các phép tính totalPages/slice trong `render.js` đang dùng đúng hằng số từng khu vực.
   - Kiểm tra router dùng hằng số Bách Khoa và phiên bản Service Worker được đồng bộ.

4. `tests/navigation-ui.test.mjs`
   - Cập nhật assertion cache Service Worker từ v1.4.1 lên v1.4.2 sau khi CI phát hiện test hồi quy cũ còn cố định phiên bản trước.

### Code commits

- `27043a90888838b787e760d590d3d340421777a8` — Set Văn Hiến pagination to six works per page.
- `d010570de37bb893acb369e4379b9d536c25832b` — Refresh service worker registration for pagination update.
- `b5e281db6ec5e5f388a728deab048ccb4b88a407` — Bump cache for six-work pagination update.
- `cb2e34f3b5acdc7061eb0e1792097e62127559dd` — Add pagination size regression tests.
- `0b4a0d7e4d0e01873a8ac276eb5d5db56563dcc5` — Update navigation test for current service worker version.

### Kiểm tra cuối cùng trên code commit

- Validate Văn Hiến native runtime: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47608140676
  - JavaScript syntax: success.
  - Relative imports: success.
  - All JavaScript regression tests: **27 passed, 0 failed**.
  - Hai test mới trong `pagination-config.test.mjs`: success.
  - Native model compile, CLI và capability catalog: success.
- Validate Data: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47608140674
- Deploy to GitHub Pages: run `47608140701` được GitHub ghi nhận ở trạng thái **pending** tại lúc cập nhật checkpoint; chưa dùng trạng thái này làm bằng chứng deploy hoàn tất.
- Không sửa `data/`; không tạo branch hoặc Pull Request.

Mong đợi giao diện sau triển khai: Văn Hiến có tối đa 6 thẻ tác phẩm trên mỗi trang (trang cuối có thể ít hơn); Đại Bách Khoa tiếp tục có 5 mục mỗi trang.


## Batch 41 — Đại Bách Khoa 10 mục mỗi trang và loại bỏ hai dòng thống kê (2026-12-06)

### Yêu cầu

- Đại Bách Khoa: đổi số mục mỗi trang từ 5 lên 10.
- Văn Hiến tiếp tục giữ 6 tác phẩm mỗi trang.
- Gỡ hẳn các dòng “Tổng số ... mục” ở Đại Bách Khoa và “Tìm thấy ... tác phẩm” ở Văn Hiến; không để nội dung này xuất hiện sau khi tải dữ liệu hoặc tìm kiếm.

### Thay đổi

1. `js/config.js`
   - Giữ `ITEMS_PER_PAGE = 6` cho Văn Hiến.
   - Đặt `ENCY_ITEMS_PER_PAGE = 10` độc lập cho Đại Bách Khoa.
   - Các phép tính số trang, cắt danh sách và định tuyến sâu Bách Khoa tiếp tục dùng `ENCY_ITEMS_PER_PAGE`.

2. `index.html`
   - Xóa `#heritage-count` — dòng “Tìm thấy ... tác phẩm”.
   - Xóa `#encyclopedia-count` — dòng “Tổng số ... mục”.

3. `js/render.js`
   - Xóa các đoạn cập nhật số tác phẩm của Văn Hiến.
   - Xóa các đoạn ghi tổng số mục, số kết quả tìm kiếm, trạng thái chỉ mục vào dòng đếm Bách Khoa đã bỏ.
   - Giữ nguyên render danh sách, lọc, tìm kiếm và phân trang.

4. `js/router.js`
   - Gỡ việc ghi thông báo định vị thành công/thất bại vào `#encyclopedia-count` vì phần tử không còn trên giao diện.
   - Việc phân giải mục, chuyển trang và highlight mục tiêu vẫn giữ nguyên.

5. `js/main.js` và `sw.js`
   - Tăng URL đăng ký Service Worker và `CACHE_VERSION` lên `v1.4.3` để trình duyệt nhận cấu hình/giao diện mới.

6. `tests/pagination-config.test.mjs`
   - Xác nhận Văn Hiến = 6 và Đại Bách Khoa = 10.
   - Kiểm tra render và router sử dụng đúng hằng số phân trang.
   - Kiểm tra hai phần tử thống kê cùng toàn bộ nơi ghi nội dung vào chúng đã được gỡ.
   - Kiểm tra đồng bộ phiên bản Service Worker.
- `tests/navigation-ui.test.mjs`
   - Cập nhật assertion cache key từ v1.4.2 lên v1.4.3 sau khi CI chỉ ra test cũ vẫn cố định phiên bản trước.

### Code commits

- `941d7bebe8317925aef71890c05e1b850cdb5ad2` — Set Bách Khoa pagination to ten items per page.
- `3315533c9051f7f4505fbca05a9e9c986350fcbe` — Remove visible catalog count labels and status writers.
- `5843c8f528ab2e19e19286ab1f7c73909f99729d` — Remove catalog count rows from both sections.
- `4440c3c694f6244756d8727f0cebf4adff62a492` — Stop writing navigation status into removed count row.
- `f3053ebc027c6d9fa47c3f56b2f21aa9f05032ee` — Refresh service worker registration for count and pagination update.
- `b23315a4667d584c54ce9936c904dd62e94fcd28` — Bump cache for ten-item Bách Khoa pagination update.
- `ed1393bdbaa03f628df798337754bf72531687b6` — Add regression tests for ten-item pages and removed labels.
- `50b66056d1e544f6a9ccba3b82cbb6644734cb2a` — Align pagination test with Service Worker v1.4.3.
- `5c9c4e135ab9e3b09483d8c72edc16d33f2af815` — Update navigation regression test for Service Worker v1.4.3.

### Kiểm tra

- Validate Văn Hiến native runtime: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47608539454
  - JavaScript syntax: success.
  - Relative imports: success.
  - All JavaScript regression tests: **28 passed, 0 failed**.
  - Native model compile, CLI và capability catalog: success.
- Validate Data: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47608539465
- Deploy to GitHub Pages: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47608539468
- Fetch lại các tệp từ `gh-pages` sau deploy:
  - `js/config.js`: `ITEMS_PER_PAGE = 6`, `ENCY_ITEMS_PER_PAGE = 10`.
  - `index.html`: không còn `heritage-count` hoặc `encyclopedia-count`.
  - `js/render.js` và `js/router.js`: không còn writer tham chiếu hai phần tử thống kê.
  - `js/main.js` và `sw.js`: cùng dùng cache version `v1.4.3`.

- Đồng bộ nhánh phát hành `gh-pages` với bốn tài nguyên của bản sửa; HEAD nhánh phát hành: `61b81b48d2e1521dbeb180e8946b28c46ca8c893`. `css/reader.css` áp dụng `margin: 0 0 24px`, `index.html` tải `reader.css?v=105`, `js/main.js` đăng ký `sw.js?v=1.4.6`, `sw.js` dùng cache `v1.4.6`.

Không sửa `data/`; không tạo branch hoặc Pull Request. Toàn bộ thay đổi được commit trực tiếp trên `main`.


## Batch 42 — Đổi tên và sắp xếp thanh lọc Bách Khoa (2026-12-06)

### Yêu cầu

- Đổi tên mục giao diện “Đại Bách Khoa” thành “Bách Khoa”.
- Bỏ nút “Tất cả” khỏi thanh lọc.
- Sắp xếp các nút theo thứ tự: Triết thuyết → Tác giả → Tác phẩm → Thể loại.
- Căn giữa toàn bộ nhóm nút.

### Thay đổi

1. `index.html`
   - Đổi tiêu đề trang và các tiêu đề chia sẻ/metadata có cụm “Đại Bách Khoa” thành “Bách Khoa”.
   - Bỏ nút lọc `data-filter="all"`.
   - Sắp xếp lại bốn nút theo đúng thứ tự yêu cầu; “Triết thuyết” là nhóm được chọn mặc định.
   - Tăng cache key của `css/reader.css` từ `v=102` lên `v=103`.

2. `css/reader.css`
   - Căn giữa cả `#encyclopedia-filter-bar` và `.encyclopedia-filter-wrap`.
   - Không thay đổi căn lề thanh lọc của mục Văn Hiến.

3. `js/router.js`
   - Sửa `updateEncyclopediaActiveFilter()` để xác định nút đang chọn bằng `data-filter`, không phụ thuộc vị trí phần tử trong DOM.
   - Bảo đảm cả nhóm Thể loại cũng được đánh dấu đúng khi điều hướng trực tiếp.

4. `js/main.js` và `sw.js`
   - Đồng bộ URL đăng ký Service Worker và cache version lên `v1.4.4` để cập nhật giao diện trên trình duyệt.

5. Kiểm thử
   - Mở rộng `tests/pagination-config.test.mjs` để xác nhận tên trang, thứ tự đủ bốn nhóm, không còn nút “Tất cả”, căn giữa CSS và cách cập nhật trạng thái nút theo `data-filter`.
   - Cập nhật `tests/navigation-ui.test.mjs` theo Service Worker `v1.4.4`.

### Code commits

- `88e9501e0bd09b39a83c7e5a0eb60a95205939cd` — Rename Bách Khoa page and reorder centered filters.
- `1179c7358d8bd34ab758d63dbdb0558e8c755301` — Center Bách Khoa filter controls.
- `666ce7c8d557cfff0fc138320739553431473fbd` — Track Bách Khoa active filter by data key.
- `9d3e15384da127af7be14764610bb392765ff50a` — Refresh service worker registration for Bách Khoa UI.
- `0faa414a374c112b861532bf4b2f68c60f440c99` — Bump static cache for Bách Khoa filter update.
- `caa870eb95a2aed8942986a10df993dab792ea09` — Add Bách Khoa tab-order and alignment regression test.
- `4f1c954c4cc74b0eda2b455bf15ec7f4a2b89081` — Align navigation regression test with Service Worker 1.4.4.

### Kiểm tra

- Validate Văn Hiến native runtime: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47609096502
  - JavaScript syntax và relative imports: success.
  - JavaScript regression tests: **29 passed, 0 failed**.
  - Native model compile, CLI và capability catalog: success.
- Validate Data: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47609096522
- Deploy to GitHub Pages: run https://github.com/thandanh83-sys/van_hien/actions/runs/47609096524 được GitHub ghi nhận ở trạng thái pending tại thời điểm cập nhật checkpoint; chưa ghi nhận là deploy thành công.
- Fetch lại từ `main` xác nhận tiêu đề, thứ tự nút, CSS căn giữa, cập nhật active filter và cache version `v1.4.4`.

Không sửa `data/`; không tạo branch hoặc Pull Request. Toàn bộ thay đổi được commit trực tiếp trên `main`.


## Batch 43 — Gỡ thẻ metadata và nguồn tham khảo khỏi phần chi tiết (2026-12-06)

### Yêu cầu

- Gỡ các khung thông tin phụ xuất hiện ở cuối nội dung chi tiết tác giả/tác phẩm như trong ảnh người dùng gửi.
- Không hiển thị các trường metadata như thời đại, quốc tịch, phong cách, chủ đề, tác giả, hình thức, thể loại, chữ viết, sắc thái và khối “Nguồn tham khảo”.
- Giữ nguyên văn xuôi nội dung chính và liên kết điều hướng tác giả/tác phẩm liên quan.

### Thay đổi

1. `js/render.js`
   - Xóa `renderRecordMetadata()`, nơi ghép các trường metadata và danh sách URL nguồn tham khảo thành thẻ phụ.
   - Gỡ lời gọi thêm thẻ metadata khỏi `ensureAccordionContent()`.
   - Giữ nguyên nội dung chi tiết được định dạng/làm sạch HTML và giữ `appendRelatedSection()` để các liên kết tác giả/tác phẩm liên quan không bị mất.

2. `css/reader.css`
   - Xóa các quy tắc `.record-metadata`, `.record-meta-grid`, `.record-meta-item` và phần trình bày danh sách nguồn tham khảo.
   - Không thay đổi CSS nội dung văn xuôi hoặc các thẻ liên quan.

3. `index.html`, `js/main.js`, `sw.js`
   - Làm mới cache key `reader.css?v=104`.
   - Đồng bộ URL Service Worker và cache version lên `v1.4.5`.

4. Kiểm thử
   - Tạo `tests/record-metadata-ui.test.mjs` để xác nhận renderer và CSS không còn sinh thẻ metadata/nguồn tham khảo, nội dung chi tiết và điều hướng liên quan vẫn còn, cache assets đồng bộ.
   - Cập nhật kiểm thử cache Service Worker trong `tests/pagination-config.test.mjs` và `tests/navigation-ui.test.mjs`.

### Code commits

- `e22c8b1ad6a09c0b9c7d4592b0fdefa1f010b248` — Remove expanded-record metadata and source panels.
- `6ef1e20afaf0ddc9981230cbc23b081c26d145f2` — Remove styling for removed record metadata panels.
- `35721a0f95c2eeeeb22f4aa79cdbcf3e7be4516f` — Refresh reader stylesheet cache for metadata panel removal.
- `b664a0d20efac2e49e046634eeb09ef81e2f597f` — Refresh Service Worker registration for reader cleanup.
- `4948b9fc2dabf7c3bba28fe19605e90b96f70658` — Bump static cache for reader metadata panel removal.
- `dfd183d68e76ac655b0c23c4b978e7a3bdf7b969` — Update pagination test Service Worker cache version.
- `80cd2ddee00f0334e075439e454151c2b6604ee2` — Update navigation test Service Worker cache version.
- `9ca209343cf08c14f615807897acb5c4ce4a07b4` — Add regression tests for hidden record metadata panels.

### Kiểm tra

- Validate Văn Hiến native runtime: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47609424513
  - JavaScript syntax và relative imports: success.
  - JavaScript regression tests: **32 passed, 0 failed**.
  - Native model compile, CLI và capability catalog: success.
- Validate Data: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47609424874
- Deploy to GitHub Pages: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47609424518
- Fetch lại các tệp từ `gh-pages` xác nhận:
  - `js/render.js` không còn renderer metadata/nguồn tham khảo, vẫn gọi `appendRelatedSection()`.
  - `css/reader.css` không còn CSS `record-metadata`.
  - `index.html` dùng `reader.css?v=104`.
  - `js/main.js` và `sw.js` dùng cache version `v1.4.5`.

Không sửa `data/`; không tạo branch hoặc Pull Request. Code được commit trực tiếp trên `main`.


## Batch 44 — Tạo khoảng cách giữa bộ lọc và nội dung Bách Khoa (2026-12-06)

### Yêu cầu

- Khắc phục tình trạng các nút lọc Bách Khoa dính sát vào thẻ nội dung đầu tiên.
- Chỉ điều chỉnh khoảng cách của Bách Khoa, không làm thay đổi bố cục Văn Hiến.

### Nguyên nhân

- `#encyclopedia-filter-bar` và `.encyclopedia-filter-wrap` là cùng một phần tử.
- Quy tắc ID `#encyclopedia-filter-bar { margin: 0; }` có độ ưu tiên CSS cao hơn `margin-bottom: 20px` ở quy tắc class, vì vậy khoảng cách dưới của hàng nút bị đặt về 0.

### Thay đổi

1. `css/reader.css`
   - Chuyển margin của `#encyclopedia-filter-bar` thành `0 0 24px`, tạo khoảng cách 24px rõ ràng giữa hàng lọc và danh sách accordion.
   - Bỏ `margin-bottom` trùng lặp trong `.encyclopedia-filter-wrap`; giữ nguyên căn giữa, cách nút và các thuộc tính bố cục khác.
   - Không thay đổi `.filter-bar` hoặc `.heritage-grid` của Văn Hiến.

2. `index.html`, `js/main.js`, `sw.js`
   - Cập nhật cache stylesheet thành `reader.css?v=105`.
   - Đồng bộ Service Worker registration và cache version thành `v1.4.6`.

3. Kiểm thử
   - Bổ sung assertion trong `tests/pagination-config.test.mjs` xác nhận quy tắc ID có `margin: 0 0 24px`.
   - Đồng bộ version trong `tests/record-metadata-ui.test.mjs` và `tests/navigation-ui.test.mjs`.

### Code commits

- `34298840477fb5e9f128532bb843bdbdfa1cb8b6` — Add clear spacing below Bách Khoa filters.
- `8513747773d95a8f7d7ecb569ff5181508626b1d` — Refresh reader stylesheet cache for Bách Khoa spacing.
- `2dc4a1fe0d06b9cf9b99d6394112173fe90c9154` — Refresh Service Worker URL for Bách Khoa spacing.
- `14415a84ee71be60595610237155a5c8f22d19a9` — Bump static cache for Bách Khoa spacing.
- `18494da0b660e049c7f423278e5bbfbfd64fbe37` — Test spacing below Bách Khoa filters.
- `de281fdc958f0e3c1cc4471fc8c791d3b905c54f` — Align reader UI test cache version.
- `39822ca8bbd5f44b0dfe71ea302f34d2c6b8e683` — Align navigation test cache version.

### Kiểm tra

- Validate Văn Hiến native runtime: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47609872800
  - JavaScript syntax và relative imports: success.
  - JavaScript regression tests: **32 passed, 0 failed**.
  - Native model compile, CLI và capability catalog: success.
- Validate Data: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47609872741
- Deploy to GitHub Pages: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47609970643. GitHub Pages xác nhận artifact của commit `17f95b397f7a36818481a3575523db7102c33d0c` đã được triển khai thành công.
- Fetch từ `main` xác nhận selector ID đã có margin-bottom 24px; test hồi quy xác nhận quy tắc này. Không thay đổi stylesheet hay cấu trúc danh mục Văn Hiến.

Không sửa `data/`; không tạo branch hoặc Pull Request. Toàn bộ thay đổi được commit trực tiếp trên `main`.


## Batch 45 — Ẩn Mộc khỏi giao diện độc lập, giữ vai trò hỗ trợ nền (2026-12-06)

### Yêu cầu

- Xóa khung “Mộc Chiêm Nghiệm” và dòng trạng thái “Đang kết nối tâm thức...” đang hiển thị trong phần kết quả Bói Thơ.
- Mộc không xuất hiện như một mục/khối giao diện riêng; tiếp tục chạy nền để hỗ trợ RAG và các AI/agent.

### Thay đổi

1. `js/main.js`
   - Gỡ hàm `generateMocAdvice()` vốn chỉ phục vụ khung Mộc trong modal Bói Thơ.
   - Xóa phần markup `#fate-ai-advice` / `#fate-ai-text` và lời gọi sinh lời khuyên riêng trong `randomPoem()`.
   - Gỡ import `buildCompactStyledPrompt()` vốn chỉ phục vụ luồng Bói Thơ đã bỏ.
   - Giữ nguyên khởi tạo nền `getSharedMocAI()` / `moc.init()` trong bootstrap.
   - Giữ nguyên luồng RAG và các tác vụ AI khác.

2. `css/components.css`
   - Gỡ CSS riêng cho `#fate-ai-advice` và `#fate-ai-text`.
   - Không xóa kiểu con trỏ `#moc-answer-text` dùng cho phần hiển thị khác.

3. `index.html`, `sw.js`
   - Làm mới cache CSS: `components.css?v=101`, `reader.css?v=106`.
   - Đồng bộ Service Worker lên `v1.4.7`.

4. Kiểm thử
   - Cập nhật `tests/moc-style-prompt.test.mjs`: xác nhận không còn panel/lời gọi Mộc riêng trong Bói Thơ, đồng thời Mộc vẫn được khởi tạo ngầm và `RagEngine` vẫn gọi Mộc sau khi làm giàu ngữ cảnh từ agent.
   - Đồng bộ các assertion cache trong `tests/pagination-config.test.mjs`, `tests/navigation-ui.test.mjs`, `tests/record-metadata-ui.test.mjs`.

### Code commits

- `1be026f06246da13cb6c4834e25b882f0b905d02` — Remove standalone Mộc advice panel and keep background runtime.
- `fa083e4b2e41c7c30a0d796fc05269a989e9f7e2` — Remove dedicated Mộc Bói Thơ panel styles.
- `63c356d91fb562b16b658012f1a4db33ee903f13` — Refresh component and reader stylesheet cache.
- `2ae415d9fcbf8a56a185842e56e19f0ab8fd6199` — Bump static cache for removing standalone Mộc panel.
- `d7c6137d09f30accf456a859f2b554ae7cba816d` — Test Mộc background-only integration.
- `38829e4bdfc5a4583a0bc7312529a7179e9809fd` — Update pagination Service Worker cache regression version.
- `9902993202d3e001711bf82376b673dab52b9a1c` — Update navigation Service Worker cache version.
- `da0971b65ab29657165e30eab6547fd1d2051936` — Update reader and Service Worker cache test versions.

### Kiểm tra

- Validate Văn Hiến native runtime: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47610684416
  - JavaScript syntax và relative imports: success.
  - JavaScript regression tests: **32 passed, 0 failed**.
  - Native model compile, CLI và capability catalog: success.
- Validate Data: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47610684379
- Deploy to GitHub Pages: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47610684414
- Fetch lại các tệp từ `gh-pages` xác nhận:
  - `js/main.js` không còn `generateMocAdvice`, `#fate-ai-advice`, `#fate-ai-text` hoặc nhãn “Mộc Chiêm Nghiệm”.
  - Khởi tạo ngầm Mộc vẫn còn trong bootstrap.
  - `css/components.css` không còn CSS của panel riêng.
  - RAG vẫn dùng `getSharedMocAI()`, `this.moc.generate()` và `enrichContextWithAgents()`.
  - Cache phát hành đồng bộ: `components.css?v=101`, `sw.js?v=1.4.7`.

Không sửa `data/`; không tạo branch hoặc Pull Request. Toàn bộ thay đổi được commit trực tiếp trên `main`.


## Batch 46 — Đồng bộ giao diện khung Lời bình trong Bói Thơ (2026-12-06)

### Yêu cầu

- Khung “Lời bình” và nhãn “Khí vận” đang thiếu điểm nhấn ở cạnh trái, màu chữ/viền vàng nhạt bị chìm so với các khung Khúc Tán Thưởng, Lời Gợi Mở và Lời Khuyên.
- Đồng bộ Lời bình với hệ thẻ ngọc thanh của các phần còn lại, giữ nguyên nội dung AI và bố cục kết quả.

### Thay đổi

1. `js/main.js`
   - Thay style inline riêng của Lời bình bằng các class giao diện có tên rõ ràng.
   - Dùng màu `--accent-text` cho tiêu đề; giữ nguyên nội dung `fortuneReflection`, nhãn khí vận và bước làm sạch HTML.

2. `css/components.css`
   - Thêm `.fortune-reflection-card` với nền ngọc nhạt và vệt nhấn trái 3px màu `--accent`, tương đồng cấu trúc các thẻ kết quả khác.
   - Đồng bộ tiêu đề và nhãn Khí vận sang màu xanh ngọc có độ tương phản rõ; nhãn có nền trắng nhẹ và viền ngọc.
   - Cho phép phần đầu thẻ tự xuống dòng trên màn hình hẹp.

3. `index.html`, `js/main.js`, `sw.js`
   - Làm mới CSS cache thành `components.css?v=102`.
   - Đồng bộ Service Worker registration và cache version thành `v1.4.8`.

4. Kiểm thử
   - Thêm `tests/fortune-reflection-ui.test.mjs` để xác nhận renderer dùng class mới, giữ sanitizer và các màu/viền nhấn ngọc thanh; xác nhận cache version mới.

### Code commits

- `e18b23ee15c84464dc13837a55b4e28da002fe8d` — js/main.js
- `a2c3af6d37f1367c72c1baf6604ecae0f1176086` — css/components.css
- `09ef6e7ee5a16ccdf77893ef32e8940af9ea7b05` — index.html
- `d45a4c5088597c62061b2062a6b2a95ad48db050` — js/main.js
- `4de90102b956ce72a8b1f8cb1ec20ee381df30f1` — sw.js
- `84726cc9fc5fcb3ce1933965c176ffad1886cd8c` — tests/fortune-reflection-ui.test.mjs

### Kiểm tra

- Validate Văn Hiến native runtime: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47611589840
  - Kiểm tra cú pháp và import: success; 59 tệp JS/MJS và 174 relative imports.
  - JavaScript regression tests: **33 passed, 0 failed**.
- Validate Data: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47611589827
- Deploy to GitHub Pages: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47611589803
- Fetch lại từ `gh-pages` xác nhận renderer, CSS `fortune-reflection-card`, cache `components.css?v=102` và Service Worker `v1.4.8` đều đã được triển khai.
- Ba test cũ dùng assertion Service Worker `v1.4.7` được cập nhật thành `v1.4.8` sau khi CI phát hiện mismatch:
  - `8d01656ae83b0eca59d3df40c2ea8cec499bb9dc`
  - `40b76eaa0cba974bc226d37219873c942c02874c`
  - `4f9601fcaff3bd89b6a1050d486d17cdcfd20ab1`
- Không sửa `data/`; không tạo branch hoặc Pull Request. Toàn bộ thay đổi được commit trực tiếp trên `main`.


## Batch 47 — Làm nổi bật tên tác phẩm trong kết quả Bói Thơ (2026-12-06)

### Yêu cầu

- Tên tác phẩm (ví dụ “Lưu Hương Ký”) trong phần “Bạn đã bốc được” hơi nhỏ và chìm.
- Tăng khả năng nhận diện tên tác phẩm nhưng vẫn giữ phong cách thư pháp và màu ngọc thanh; không làm ảnh hưởng dòng dẫn, thông tin tác quyền và các phần kết quả khác.

### Thay đổi

1. `js/main.js`
   - Bọc riêng tên tác phẩm trong `<span class="fate-work-title">`.
   - Tiếp tục escape tên tác phẩm bằng `escapeHTML()`; không thay đổi dữ liệu tác phẩm hoặc nội dung trích dẫn.

2. `css/reader.css`
   - Tạo kiểu riêng cho `#fate-title .fate-work-title`.
   - Tăng cỡ chữ trên màn hình lớn bằng `clamp(2.4rem, 5vw, 3rem)`; trên màn hình nhỏ dùng `clamp(2.2rem, 8vw, 2.6rem)`.
   - Giữ font thư pháp Alex Brush, tăng độ rõ bằng màu `--accent-text`, nét chữ nhấn rất nhẹ và bóng chữ tinh tế.
   - Không thay đổi kiểu chữ của dòng “Bạn đã bốc được”, dòng tác quyền hoặc ghi chú tác quyền.

3. `index.html`, `js/main.js`, `sw.js`
   - Làm mới stylesheet cache thành `reader.css?v=107`.
   - Đồng bộ Service Worker registration và cache version thành `v1.4.9`.

4. Kiểm thử
   - Thêm `tests/fate-work-title-ui.test.mjs` để kiểm tra markup an toàn, font-size, màu chữ, độ nhấn và responsive.
   - Đồng bộ cache assertion cũ trong các test điều hướng, phân trang, metadata tác phẩm và khung Lời bình.

### Code commits

- `f0a8cfddc8d0f70c751e7b3ba3769b6f91ac7907` — Bọc tên tác phẩm riêng trong renderer.
- `ec301bb9110f16467b9bf88a13d8b3f9fd8001a1` — Tăng kích thước và độ tương phản tiêu đề bằng CSS.
- `7101c71a0f8ee93a0c309823cf588ffdc3a7d10f` — Làm mới cache reader stylesheet.
- `9d4bbfe0c58ee261b4cdf4775507a6b0276324f8` — Làm mới URL đăng ký Service Worker.
- `5f9726045d0aeaca576086872c8a172ac33b62f4` — Nâng cache Service Worker lên v1.4.9.
- `541eccc12941d4ac0efa9999db811016d05d7f54` — Thêm kiểm thử hồi quy tiêu đề tác phẩm.
- `da59fa2376215fbd51489fae7b6394f652a9aad5`, `a253786aa97e5e78936f325f50fc8d53df07b8e8`, `ba2365d8cee50aa5fe3a176bff7df71f32953f90`, `ed5401ed973778b7784b79e7eb6e062ec4bf734b`, `1932723bd8f418016ba8108779debad75011d705` — Đồng bộ các kiểm thử cache với phiên bản mới.

### Kiểm tra

- Validate Văn Hiến native runtime: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47614618483
  - Kiểm tra 60 tệp JS/MJS và 174 relative imports.
  - JavaScript regression tests: **34 passed, 0 failed**.
- Validate Data: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47614618474
- Deploy to GitHub Pages: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47614618543
- Fetch lại các tệp từ `gh-pages` xác nhận markup tiêu đề, CSS mới, `reader.css?v=107` và Service Worker `v1.4.9` đã được triển khai.
- Không sửa `data/`; không tạo branch hoặc Pull Request. Toàn bộ thay đổi được commit trực tiếp trên `main`.


## Batch 48 — Giữ tiêu đề tác phẩm lớn nhưng làm nhẹ nét chữ (2026-12-06)

### Yêu cầu

- Người dùng phản hồi tiêu đề tác phẩm sau Batch 47 quá đậm; chỉ cần chữ lớn hơn, không cần tăng độ dày nét.
- Giữ cỡ chữ đã tăng, giảm độ nặng của nét thư pháp và làm màu xanh nhẹ hơn.

### Thay đổi

1. `css/reader.css`
   - Giữ kích thước tiêu đề: `clamp(2.4rem, 5vw, 3rem)` trên màn hình lớn và `clamp(2.2rem, 8vw, 2.6rem)` trên màn hình nhỏ.
   - Giảm `font-weight` từ 600 xuống 400.
   - Đổi màu chữ từ `--accent-text` sang `--accent` để nhẹ hơn.
   - Bỏ `text-shadow` và `-webkit-text-stroke`; giữ font Alex Brush, line-height và bố cục.

2. `index.html`, `js/main.js`, `sw.js`
   - Làm mới reader stylesheet cache thành `reader.css?v=108`.
   - Đồng bộ Service Worker registration và cache thành `v1.5.0`.

3. Kiểm thử
   - Cập nhật `tests/fate-work-title-ui.test.mjs` để xác nhận cỡ chữ vẫn lớn, màu dùng `--accent`, font-weight là 400 và không có bóng/viền nét nhân tạo.
   - Đồng bộ các cache assertion trong navigation, pagination, record metadata và fortune reflection tests.

### Code commits

- `c2c4ecb2b3e3ae2a4fb62af44b8e086e64545cd2` — Làm nhẹ kiểu chữ trong reader.css.
- `f98d49066c84dcd36922713af06babce0eba912a` — Cập nhật cache reader stylesheet.
- `1904f3c51aff2e1ecd92ec579397d960752c90f5` — Cập nhật URL đăng ký Service Worker.
- `83a96a87728f665544d0fbeb886266a109725387` — Nâng cache lên v1.5.0.
- `406b1b1a4ec8d5c6437d966b912490c7f491f7a2` — Cập nhật kiểm thử tiêu đề nhẹ nét.
- `6da8998f194a97fc1cd9a98814e95629c20b36bd`, `524c6108784f72da18889af724c11e9664a5b831`, `318c5efc54dffdadd8d5f800e0ee7ce4987f1464`, `c63ae841eab7103bdd0ebd9c08f2b80c8a3e1dc5` — Đồng bộ cache assertions.
- `3eb68e0739578798640e89926ca0ee1f0ae68a22` — Sửa assertion màu chữ ngọc sáng.

### Kiểm tra

- Validate Văn Hiến native runtime: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47615616530
  - Kiểm tra 60 tệp JS/MJS và 174 relative imports.
  - JavaScript regression tests: **34 passed, 0 failed**.
- Validate Data: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47615616512
- Deploy của commit code cuối đang được xếp hàng; sẽ xác nhận lại từ nhánh `gh-pages` sau khi hoàn tất.
- Không sửa `data/`; không tạo branch hoặc Pull Request. Tất cả thay đổi được commit trực tiếp trên `main`.


## Batch 49 — Giới hạn prompt RAG và đưa các câu hỏi chuyên biệt về Master/Agent (2026-12-06)

### Nguyên nhân lỗi prompt 2.399/2.048 token

- Worker dùng context window cố định 2.048 token, dự trữ 256 token đầu ra và 96 token cho chat template.
- RAG trước đó ghép system prompt nền của Worker với style prompt đầy đủ có nhiều ví dụ few-shot, dữ liệu truy xuất, lịch sử hội thoại và phần làm giàu từ 11 Agent.
- Các phần ngữ cảnh chưa có ngân sách chung, dẫn đến prompt vượt context window.

### Thay đổi đã triển khai

1. `js/ai/moc-style.js`
   - Thêm `buildRagStylePrompt()`: chỉ mang quy tắc giọng điệu ngắn, không lặp ví dụ few-shot cho mỗi lượt RAG.

2. `js/runtime/rag-engine.js`
   - Giới hạn dữ liệu RAG: tối đa 1.200 ký tự; mỗi đoạn nội dung bản ghi tối đa 340 ký tự, giữ ID/nhan đề/tác giả.
   - Giới hạn lịch sử hội thoại 180 ký tự, phần dữ liệu 1.200 ký tự và agent enrichment 360 ký tự khi ghép prompt.
   - Dùng style prompt ngắn thay vì full few-shot prompt.
   - Factoid, deep query và các intent chuyên biệt không còn được phân loại vào nhánh RAG trực tiếp.

3. `js/ai/agent-context-provider.js`
   - Vẫn gọi các Agent theo luồng song song hiện có; giới hạn phần kết quả đưa vào prompt tối đa 360 ký tự, thêm trọn nhận định thay vì cắt giữa câu.

4. `js/ai/master.js`
   - Bổ sung Fortune vào dispatcher dựa trên AgentRegistry.
   - Các factoid được chuyển về handler của Master/LiteratureAgent; deep query về pipeline Agent.
   - Nếu nhánh RAG hiện tại không trả được kết quả, Master dispatch vẫn có thể cung cấp kết quả theo handler hiện hành.

5. Kiểm thử
   - Thêm `tests/rag-optional-moc.test.mjs` kiểm tra giới hạn context, style prompt gọn và route factoid/deep query.
   - Bổ sung test xác nhận “Ai viết Truyện Kiều?” gọi LiteratureAgent và Fortune gọi FortuneAgent.
   - Sửa assertion test Fortune theo `facetQuery` thực tế là `gieo que`.

### Lưu ý kiến trúc theo yêu cầu mới của người dùng — CHƯA HOÀN TẤT

Người dùng xác định MasterAI là bộ điều phối chính; AI/Agent hiện có là năng lực phục vụ người đọc. Mộc chỉ là trợ lý nội bộ cho Master: hỗ trợ diễn đạt câu hỏi, thu thập/tổ chức dữ liệu và rà soát độ phù hợp giữa câu hỏi, bằng chứng và đáp án. Mộc không phải Master, không phải Agent chính, không trả lời người dùng độc lập và không được dùng làm cơ chế dự phòng thay cho Agent.

- Hiện `MasterAI.processQuery()` vẫn còn một nhánh gọi `askHybrid() → RAG + Mộc` cho một số truy vấn chưa thuộc nhóm factoid/deep/specialist; nhánh này chưa khớp hoàn toàn với kiến trúc mới.
- Chưa được tuyên bố Mộc đã chuyển hoàn toàn thành trợ lý nội bộ của Master. Cần batch riêng để bỏ đường Mộc trả lời trực tiếp người dùng và xác định hợp đồng review nội bộ không ghi đè kết quả Agent.
- Mục tiêu 0,1 giây không thể bảo đảm cho toàn bộ vòng đời có tải mô hình hoặc suy luận LLM trên mọi thiết bị. Có thể đặt mục tiêu dưới 100 ms cho phân luồng, tra cứu cục bộ đã lập chỉ mục và phản hồi ban đầu; mọi số liệu phải được benchmark trên thiết bị thực. Không được tuyên bố SLA 100 ms cho suy luận Mộc khi chưa đo.

### Kiểm tra

- Validate Văn Hiến native runtime: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47619039926
  - Kiểm tra 61 tệp JS/MJS và 176 relative imports.
  - JavaScript regression tests: **40 passed, 0 failed**.
- Validate Data: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47619039949
- Deploy to GitHub Pages: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47619040058
- Fetch lại các tệp trên `gh-pages` xác nhận prompt ngắn, giới hạn context, agent enrichment và route Master/Agent đã triển khai.
- Không sửa `data/`; không tạo Agent mới; không tạo branch hoặc Pull Request. Các thay đổi được commit trực tiếp trên `main`.


## Batch 50 — Thay browser LLM bằng Native Mộc Core (2026-12-06)

### Cơ sở và phạm vi

- Review base: main tại e42127090a173431e26226a982e92927a1b8d5de.
- Code commit: 15b3f9514f1ceac03b7880d696b01d19e98263ef.
- Fix/test commit: 620e585a604ad310601ee0ece79644aab69bfb40.
- Chuyển nhánh RAG trên website khỏi Wllama 4.0.0 và Qwen2.5-0.5B GGUF sang các Engine JavaScript nội bộ.
- Không tạo Agent mới; MasterAI và 11 Agent hiện có được giữ nguyên.
- Không thay đổi corpus tác giả/tác phẩm. Chỉ cập nhật static-assets.json và data-version.json để đồng bộ manifest runtime.

### Files changed

- js/runtime/moc-core.js — thêm LanguageEngine, EvidenceEngine, ReasoningEngine, SynthesisEngine, VerificationEngine và NativeMocCore.
- js/runtime/rag-engine.js — dùng DataHub + NativeMocCore; truy xuất metadata/detail và giữ trạng thái thiếu bằng chứng.
- js/main.js — bỏ bootstrap khởi chạy tải mô hình sau 5 giây.
- sw.js — bỏ llm-client/worker khỏi precache, thêm moc-core.js và tăng cache lên v1.5.2.
- data/manifests/static-assets.json, data/manifests/data-version.json — cập nhật tài nguyên cache và revision token, không sửa dữ liệu tác giả/tác phẩm.
- tests/moc-core.test.mjs — kiểm thử Engine, citation và dữ liệu lỗi.
- tests/rag-optional-moc.test.mjs, tests/moc-style-prompt.test.mjs và các test cache version — cập nhật theo native runtime.
- Xóa js/runtime/llm-client.js và js/runtime/llm.worker.js.
- Tài liệu README, AI routing, runtime và thư mục assets/models được đồng bộ với kiến trúc mới.

### Kết quả kiểm tra

- Validate Văn Hiến native runtime: **success**, run 825 — https://github.com/thandanh83-sys/van_hien/actions/runs/47623394490.
- Validate Data: **success**, run 1517 — https://github.com/thandanh83-sys/van_hien/actions/runs/47623394500.
- Deploy GitHub Pages: **success**, run 1853 — https://github.com/thandanh83-sys/van_hien/actions/runs/47623394482.
- Auto Update Manifests: **success**, run 627 — https://github.com/thandanh83-sys/van_hien/actions/runs/47623394541.
- Lần chạy đầu có lỗi do các test còn cố định cache v1.5.1 và revision token của static-assets.json chưa cập nhật; đã sửa trong commit 620e585... và lần chạy sau thành công.

### Hợp đồng hiện tại và giới hạn

- RAG native tổng hợp từ các trường có trong bản ghi DataHub; giữ ID và trạng thái quy thuộc tác giả/kiểm chứng.
- MasterAI vẫn điều phối luồng và giữ fallback dispatch khi RAG không có câu trả lời.
- Đây là hệ xử lý xác định theo quy tắc, không phải LLM; không được tuyên bố năng lực sáng tác/suy luận mở tương đương mô hình ngôn ngữ.
- Mục tiêu xử lý dưới một giây chưa được benchmark và chưa được xác nhận.

### Công việc còn lại

- Rà soát toàn repository để tìm tham chiếu mô hình/runtime còn sót ngoài production path, đồng bộ tài liệu và Service Worker comments.
- Kiểm thử thực tế nhiều nhóm câu hỏi và đánh giá chất lượng phản hồi native, nhất là câu hỏi phân tích văn học sâu.
- Benchmark thời gian phản hồi trên trình duyệt và thiết bị thực.


### Batch 50B — Dọn dấu vết tài liệu và chú thích runtime (2026-12-06)

- Cập nhật `runtime/README.md`: xác nhận Native Mộc Core là runtime production của website; OM-0 là prototype CLI riêng, không bắt buộc huấn luyện/checkpoint để website hoạt động.
- Cập nhật chú thích model cũ trong `js/ai/master.js`.
- Bỏ các số thời gian cố định chưa được benchmark trong header/tầng của `js/ai/moc-hybrid.js`.
- Làm sạch chú thích Wllama/LLM cũ trong `sw.js`, giữ nguyên bộ xử lý tài nguyên WASM tổng quát.
- Phần cần rà soát riêng: hợp đồng vai trò Mộc dưới quyền MasterAI và ranh giới giữa tổng hợp nội bộ với câu trả lời cuối. Không coi batch dọn tài liệu/chú thích là hoàn tất kiểm định kiến trúc đó.


### Kết quả xác minh Batch 50B

- Commit dọn tài liệu/chú thích: 42feb42f89874d5ccaaa4bd5fd8c4c2e00aef1e3.
- Validate Văn Hiến native runtime: **success**, run 827 — https://github.com/thandanh83-sys/van_hien/actions/runs/47623664922.
- Validate Data: **success**, run 1521 — https://github.com/thandanh83-sys/van_hien/actions/runs/47623664869.
- Deploy GitHub Pages: **success**, run 1855 — https://github.com/thandanh83-sys/van_hien/actions/runs/47623664872.
- Auto Update Manifests: **success**, run 629 — https://github.com/thandanh83-sys/van_hien/actions/runs/47623664970; không có thay đổi manifest cần commit.
- Xác minh trực tiếp trên main: `js/main.js`, `js/runtime/rag-engine.js`, `js/ai/master.js`, `js/ai/moc-hybrid.js`, `sw.js` không còn import/tải/suy luận Wllama hoặc Qwen.
- Xác minh API contents: `js/runtime/llm-client.js` và `js/runtime/llm.worker.js` đều không còn tồn tại (404).
- Các kết quả tìm kiếm cũ trong GitHub index có thể còn trỏ đến phiên bản trước; đã kiểm tra lại nội dung hiện hành bằng cách fetch từng file trên nhánh main. Những nhắc tên Wllama/Qwen trong checkpoint là lịch sử các đợt trước, không phải đường chạy production.

### Trạng thái triển khai

Đợt này đã chuyển **đường RAG production của website** khỏi mô hình ngoài sang Native Mộc Core. Đây chưa phải hoàn tất việc xây dựng toàn bộ năng lực ngôn ngữ/lập luận/sáng tạo của Mộc: các Engine hiện tại chủ yếu xử lý theo quy tắc và dữ liệu, chưa tương đương một LLM. Cần tiếp tục mở rộng và kiểm định Language/Reasoning/Synthesis Engine, đánh giá chất lượng nhiều dạng câu hỏi, rồi benchmark hiệu năng thực tế. Không tuyên bố mục tiêu dưới một giây đã đạt.


### Batch 51C — Port and integrate input-understanding experiments (2026-12-06)

Source inspected:
- Experimental repository: `thandanh83-sys/thunghiem`, current `main` snapshot `359a9fc8483c9bc2e09a253166159436e33f84d0`.
- Inspected the language-adaptation/input-understanding modules, parser integration, benchmark and operational-architecture notes before porting. The latest source-repository commit itself only changed a data manifest; the relevant implementation was already present in earlier commits.

Files added:
- `js/ai/language-adaptation.js`
- `js/ai/input-understanding.js`
- `tests/language-adaptation-benchmark.test.mjs`
- `docs/OPERATIONAL_ARCHITECTURE.md`

Files integrated/updated:
- `js/ai/smart-input-parser.js`: run language adaptation and input understanding before legacy intent parsing; retain existing parser output fields and attach the detailed `understanding` record.
- `js/ai/master.js`: use the analysis record before dispatch; enforce clarification and out-of-domain guards before Agent/RAG handling.
- `js/ai.js`: export the new public facades.
- `js/utils.js`: add canonical `stripHtml()`.
- `js/runtime/rag-engine.js` and `js/runtime/moc-core.js`: use the shared cleaner instead of duplicating HTML-cleaning regexes.
- `tests/language-adaptation-benchmark.test.mjs`: port the experimental benchmark, repair its asynchronous mock-storage cleanup, and add shared-cleaner/n-gram regression tests.
- `js/ai/memory-engine.js`: add word boundaries to author/work cue matching. This fixes the existing false positive where the substring `cu` inside `cua` could incorrectly select an author instead of the work.
- `sw.js`, `js/main.js`, and cache-version tests: synchronize the Service Worker cache version and registration URL to `v1.5.4`.

Architecture verification and limits:
- The 15-component description is grouped as eight expression-axis components plus seven semantic-axis components; several groups contain helper objects, so it is not a count of 15 separately exported symbols.
- The benchmark has seven top-level Node test declarations containing the language-variation groups and 30 A/B/C cases. The 100-point score is computed from selected assertions; it is not a universal language-understanding score.
- The implementation remains dictionary/rule-based. The confidence value is heuristic, not a calibrated probability and not LLM-level language understanding.
- MasterAI currently enforces the clarification and out-of-domain guards. Other route labels remain analysis metadata and/or flow through the existing parser/dispatch branches; do not claim every label has a dedicated production handler.
- `DialogueEngine` and `InsightValidator` exist as exported modules but were not found as direct calls in the inspected MasterAI dispatch path. The operational architecture document records this distinction.
- `stripHtml()` is a plain-text extraction helper, not a replacement for HTML output sanitization.

Validation:
- Native Runtime workflow: **success**, run 854 — https://github.com/thandanh83-sys/van_hien/actions/runs/47641953611.
- JavaScript regression tests: **72/72 passed**, 0 failed.
- JavaScript syntax and relative-import checks: **success**.
- Native model source compilation, CLI check and capability-catalog validation: **success**.
- Validate Data workflow: **success**, run 1568 — https://github.com/thandanh83-sys/van_hien/actions/runs/47641953597.
- GitHub Pages deployment: **success**, run 1884 — https://github.com/thandanh83-sys/van_hien/actions/runs/47641953633.
- Auto Update Manifests: **success**, run 646 — https://github.com/thandanh83-sys/van_hien/actions/runs/47641816108.
- Final code/test commit in this batch: `896c6bbd6c26d74c6c8bffedbc8efc747e888b7d`.

This batch is validated for the current CI suite. It does not certify that the rule-based input layer understands arbitrary unseen language or that every architecture component described in the experimental notes is fully wired into production.

## Batch — Input Understanding semantic matrix and verification (2026-12-06)

### Nguồn thử nghiệm
- Repository thử nghiệm: `thandanh83-sys/thunghiem`, branch `main`.
- Commit thêm ma trận 15 nhóm: `5c7c3fdd183b1d42e70f99ba5ffc3baa37a75611`.
- Tệp thử nghiệm: `tests/input-understanding-semantic-matrix.test.mjs`.
- Commit tài liệu kiến trúc mới nhất đã thấy ở nguồn thử nghiệm: `9227d89eef1cfd92561407a5ec6b745af071fd7b`.

### Phần đã chuyển sang repository chính
- `tests/input-understanding-semantic-matrix.test.mjs`: thêm 15 nhóm ý định/tuyến xử lý và một kiểm tra SmartInputParser giữ kết quả InputUnderstanding.
- `js/ai/language-adaptation.js` và `js/ai/input-understanding.js`: đã được port từ repo thử nghiệm trong các commit trước.
- `js/ai/smart-input-parser.js`: gọi InputUnderstanding và giữ kết quả phân tích trong `parsed.understanding`.
- `js/ai/master.js`: hiện chặn đầu vào cần làm rõ và đầu vào ngoài phạm vi trước khi đi tiếp.
- `js/ai.js`: export InputUnderstanding và LanguageAdaptation.
- `js/utils.js`: sửa regex trong `stripHtml()` bị escape thừa, nguyên nhân làm Node báo `SyntaxError: Invalid regular expression flags`.

### Kiểm thử đã xác minh
- Repo thử nghiệm `thunghiem`, commit `5c7c3fdd183b1d42e70f99ba5ffc3baa37a75611`:
  - JavaScript tests: **84/84 pass, 0 fail**.
  - Validate Data: success.
  - GitHub Pages deploy: success.
  - Native Runtime workflow: failure ở bước CLI do thiếu module Python `om0_model`; không coi toàn bộ CI của repo thử nghiệm là xanh.
- Repo chính `van_hien`, commit `2987d79c21469a260c8ea75241f6c77aa62017b3`:
  - JavaScript tests: **88/88 pass, 0 fail**.
  - JavaScript syntax: success.
  - Relative module imports: success.
  - Native model source compile và CLI: success.
  - Imported capability catalog: success.
  - Validate Data: success.
  - GitHub Pages deploy: success.
  - Native Runtime workflow: success.
- Workflow runs của repo chính:
  - Native Runtime: https://github.com/thandanh83-sys/van_hien/actions/runs/47642228141
  - Validate Data: https://github.com/thandanh83-sys/van_hien/actions/runs/47642228201
  - GitHub Pages: https://github.com/thandanh83-sys/van_hien/actions/runs/47642228123

### Giới hạn và việc còn phải kiểm tra
- Benchmark Language Adaptation hiện kiểm tra 25 nhóm biến thể biểu đạt, 30 ca A/B/C, bất biến ngữ nghĩa và thang điểm nội bộ. Thang 100 điểm là điểm của bộ ca kiểm thử đã chọn, không phải chứng nhận bao phủ mọi ngôn ngữ tự nhiên.
- Ma trận mới kiểm tra 15 nhóm ý định/tuyến ở cấp `InputUnderstanding.analyze()` và xác nhận SmartInputParser giữ kết quả này. Chưa được xem là kiểm thử end-to-end cho toàn bộ dispatch.
- `MasterAI.internalHandle()` hiện xử lý trực tiếp các tuyến Clarification và Out-of-domain; các tuyến Dialogue, Evidence, Creative/Literary, Correction, Catalog và một số tuyến chuyên môn vẫn cần đối chiếu với adapter/handler production trước khi khẳng định route của InputUnderstanding được thực thi đầy đủ.
- Greeting/thanks trong production hiện có đường xử lý Hybrid Tier 1 đã ghi ở checkpoint trước; cần thống nhất ánh xạ logical route `Dialogue` với handler hiện hữu thay vì tạo thêm một luồng trùng lặp.
- `InputUnderstanding` đọc lịch sử qua `MemoryEngine.getData()` để phân giải đại từ và câu cụt. Vì vậy, “trước MemoryEngine” chỉ đúng với bước ghi nhớ/điều phối downstream; không thể hiểu là hoàn toàn không đọc MemoryEngine trước khi phân tích ngữ cảnh.
- Không sửa đè toàn bộ MasterAI hoặc RAG trong batch này. Cần hoàn tất kiểm thử dispatch theo từng route trước khi thay đổi luồng production.



## Completed batch: integrate input understanding inside Native Mộc Core

Date: 2026-12-06
Source experiment: `thandanh83-sys/thunghiem/main` (latest reviewed commit `5c7c3fdd183b1d42e70f99ba5ffc3baa37a75611`).

### Integration

- The expression and semantic modules already ported to production are now invoked again at the Native Mộc Core boundary in `js/runtime/moc-core.js`.
- Mộc receives the raw question, runs `InputUnderstanding.analyze()`, and retains the complete analysis record in `result.inputUnderstanding`.
- Mộc uses the adapted/reconstructed query and any resolved entity as input to its existing `LanguageEngine`.
- Mộc returns a clarification response before evidence selection when the referent/intent is materially ambiguous.
- Mộc rejects explicitly out-of-domain requests before literary evidence selection.
- Existing MasterAI orchestration and the public APIs remain unchanged; Mộc's new check is an internal validation boundary, not a new top-level dispatcher.
- Updated `docs/OPERATIONAL_ARCHITECTURE.md` to distinguish the upstream parser/MasterAI boundary from Mộc's internal recheck.

### Regression coverage

- Added tests to `tests/moc-core.test.mjs` for accentless input, retained input-understanding audit, unresolved references and out-of-domain requests.
- Existing grounded evidence/citation tests remain in place.

### Validation status

- Final validation passed on code/test checkpoint `1820c77350a046d9df5dbdd2bb5a70cee8a82914`:
  - JavaScript regression tests: **91/91 pass, 0 fail**.
  - JavaScript syntax: success.
  - Relative module imports: success.
  - Native model source compilation: success.
  - Native model CLI: success.
  - Capability catalog validation: success.
  - Native Runtime workflow: https://github.com/thandanh83-sys/van_hien/actions/runs/47643410466
- The first integration run exposed two compatibility issues: a single retrieved record and an explicit target entity were incorrectly stopped by the clarification guard. The guard was narrowed so one unique evidence record can resolve a singular referent, while competing-entity ambiguity still requires clarification. A test assertion was also aligned with the actual audit field name `raw`. The corrected run above passed all 91 tests.
- Data validation and Pages deployment also passed on the surrounding integration commits; the final code validation is the Native Runtime run above.


## Completed batch: deepen Agent semantics, context and literary synthesis

Date: 2026-12-06
Experimental source: `thandanh83-sys/thunghiem/main`
- Feature commit reviewed: `abf7efd196a788d50dd07f2ea87c1aa74091fe4a`
- Latest experiment main at review time: `fe96540bc55b902b3987048f534f04e10f6c7b71`

### Scope ported to production

- Added `js/ai/agents/agent-semantics.js` for Vietnamese query adaptation, semantic focus detection, entity matching, safe plain-text extraction and authorship caveats.
- Deepened Analysis, Character, Comparison, History, Knowledge, Literature and Poetics Agents; updated the two contemplative Agents to accept focus-aware options.
- Added focus-aware `SmartInputParser` output and propagated the shared dispatch context from MasterAI into registered Agents, factoid handlers and the multi-perspective pipeline.
- Expanded the MasterAI literary pipeline to combine Analysis, Khúc Tán Thưởng, Lời Gợi Mở, Poetics symbol extraction and Knowledge relations with independent graceful fallbacks.
- Added optional AgentContextProvider enrichment with malformed-record guards and history-cue gating.
- Added LiteraryEngine structure extraction for stanzas, opening/closing lines, repeated tokens, imagery terms, contrast pairs and rhetorical-question lines.
- Added `tests/agent-deepening.test.mjs` (five grouped integration tests).
- Kept the MasterAI application dispatcher, Native Mộc/RAG boundary, existing output sanitization and production verification path. No new model server, provider API or generative-model dependency was introduced.

### Source experiment verification

- JavaScript test run: **89/89 pass, 0 fail** at feature commit `abf7efd196a788d50dd07f2ea87c1aa74091fe4a`.
- Deploy to GitHub Pages: success.
- Auto Update Manifests: success for that feature commit.
- Validate Data: failed because `data/manifests/static-assets.json` contained a stale offline revision token.
- Native Runtime: syntax/import and all 89 JavaScript tests passed, but the workflow then failed at the native CLI because `runtime/model/openmind_lm.py` could not import `om0_model`.
- A later manifest-only commit `fe96540bc55b902b3987048f534f04e10f6c7b71` became the experiment main head; no associated workflow result was available during this review. Do not describe the full experimental CI as green.

### Production safeguards

- Shared plain-text cleaning uses the production `stripHtml()` utility.
- A record without explicit verified authorship status is described as an attribution recorded in the database, not as a proven author claim.
- AgentContextProvider only invokes HistoryAgent when a historical cue is present (the experiment condition otherwise invoked it unconditionally).
- Malformed records are filtered before provider selection.
- Agent-generated HTML is passed through the existing MasterAI sanitizer.
- Relationship evidence remains tied to DataHub/record IDs; Agents do not mint IDs or turn unverified attribution into confirmed authorship.

### Production validation

- Initial production CI on commit `0118a8426024555061d4da4c6db90766fd1f6207`:
  - JavaScript tests: **94/96 pass, 2 fail**.
  - First regression: existing MasterAI fallback contract expected the legacy AnalysisAgent fallback sentence. Restored that exact fallback text.
  - Second regression: one-line thanh-law wording overstated compliance. Changed it to report only the observed 2–4–6 pattern and explicitly state that one line cannot establish the law of the whole poem.
  - Syntax/import checks passed before the tests.
  - Validate Data passed: https://github.com/thandanh83-sys/van_hien/actions/runs/47644495323
  - Auto Update Manifests passed and generated the latest manifest commit: https://github.com/thandanh83-sys/van_hien/actions/runs/47644495582
  - GitHub Pages deploy passed: https://github.com/thandanh83-sys/van_hien/actions/runs/47644495593
- Corrections and final production validation:
  - Commit `c3af28c2834dab2c18f98abc9d4bcf7d1268219b` restored the existing AnalysisAgent fallback wording and changed the single-line prosody description to explicitly require whole-poem checks.
  - The first retry passed 95/96; the remaining assertion required the exact caution phrase `cần xét thêm`. That wording was clarified in commit `d4c304970d790c0e0bf68ab7d043ab3d6f363824`.
  - Final Native Runtime: **96/96 JavaScript tests pass, 0 fail**; syntax and relative imports pass; native model sources compile; native CLI passes; capability catalog validation passes.
  - Native Runtime: https://github.com/thandanh83-sys/van_hien/actions/runs/47644695733
  - Validate Data: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47644695653
  - Auto Update Manifests: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47644695691
  - GitHub Pages deploy: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47644695675
  - Confirmed `data/manifests/static-assets.json` now includes `./js/ai/agents/agent-semantics.js`; the automatic manifest workflow completed successfully.
- The source experiment's unrelated native CLI failure (`om0_model` import) and stale manifest token were not carried into production; production's own runtime and data workflows both pass.


## Migration Batch 1 — Establish Mộc capability registry on source repository (2026-12-07)

Base commit: `75d96b3e10e3c83c8ebe2b8301f1e4dc223d3d31`.

### Scope
- Added `js/ai/capabilities/index.js` as the canonical Mộc capability registry.
- The registry currently adapts the 11 existing specialist modules from `js/ai/agents/`; it does not duplicate their implementations or change their behavior.
- Adapter methods forward calls with the original specialist object as `this`, preserving existing method contracts.
- Capability metadata is derived from each specialist's existing `agentInfo`, including method mappings, readable data scopes and delegation metadata.
- Added `tests/moc-capability-registry.test.mjs` to verify the 11 registered capabilities, every declared method, task lookup, registry validity and Analysis delegation to Khúc Tán Thưởng/Gợi Mở.

### Architecture boundary
- This is a safe foundation batch, not the full Mộc migration.
- `MasterAI` remains the active production orchestrator in this commit.
- No data files, author/work records, UI routes, RAG behavior, Service Worker cache version or manifest files were intentionally changed.
- The next migration batch must wire the Mộc orchestrator against this registry while retaining the current public API as a compatibility facade; do not remove the legacy specialist modules until their imports and runtime contracts have been migrated and tested.

### Validation

- Test fixture follow-up: commit `d807dfdf93eb0a3b4f83ac69b199f8d5eb072dbd` corrected the explicit expected capability ordering; no production runtime code changed in that correction.
- Native Runtime: **success**, **100/100 JavaScript tests passed**, 0 failed; JavaScript syntax and relative imports passed; native model source compilation, CLI check and capability-catalog validation passed. Run [47739100243](https://github.com/thandanh83-sys/van_hien/actions/runs/47739100243).
- Validate Data: **success**; detail structure, metadata and content audits passed; data integrity reported 94 works, 82 authors, 24 genres and 18 theory volumes with 0 errors and 0 warnings; generated data-system map is current. Run [47739100279](https://github.com/thandanh83-sys/van_hien/actions/runs/47739100279).
- Auto Update Manifests: **success**; generated manifest update commit `1b13c2b0b91a2c8c6ac5ef749c94aec1c6af71af`.
- Deploy to GitHub Pages: **success**. Run [47739100298](https://github.com/thandanh83-sys/van_hien/actions/runs/47739100298).
- GitHub Pages build and deployment: **success** on final code commit `d807dfdf93eb0a3b4f83ac69b199f8d5eb072dbd`. Run [47739099455](https://github.com/thandanh83-sys/van_hien/actions/runs/47739099455).

Batch 1 is validated and closed. The Mộc capability registry is available, but `MasterAI` remains the active application orchestrator. The next batch must migrate orchestration behind compatibility-preserving APIs and must not remove legacy entry points until all callers and tests are covered.


## Migration Batch 2 — Mộc becomes the single production orchestrator (2026-12-07)

Base commit: `bd914bc52224d6700fb4bb96ce6bfb311b34e9a4`.

### Architecture changes
- Moved the existing production orchestration implementation into `js/ai/moc-master.js`; Mộc now owns input understanding, memory context resolution, capability dispatch, literary multi-perspective processing, catalogue fallback, Native RAG, progress callbacks and output rendering.
- Replaced `js/ai/master.js` with a compatibility facade. `MocAI`, `MasterAI` and `AIDispatcher` resolve to the exact same object; the legacy names no longer contain separate orchestration logic.
- Replaced the former three-tier template/agent/cache implementation in `js/ai/moc-hybrid.js` with a compatibility adapter that forwards to `MocAI.dispatch()`. No independent Hybrid brain or answer cache remains.
- Mộc now dispatches registered tasks through `MocCapabilityRegistry` and `MocCapabilityMap`, not directly through the old AgentMap task router.
- Moved Native RAG into the central Mộc request path. The UI's `processQuery()` now delegates every request to the same `MocAI.dispatch()`; it no longer performs a separate Hybrid/RAG pass or a second fallback dispatch.
- Source-verification requests are routed through Native RAG so the NativeMocCore evidence-ID verifier can check retrieved evidence instead of returning only a generic verification promise.
- Preserved the public methods `parseIntent`, `analyzeInput`, `dispatch`, `processQuery`, and `validate`, plus the `MasterAI` and `AIDispatcher` export names.
- Updated `js/ai.js`, `js/ask-dao.js`, `js/audit.js`, and routing/operational architecture documentation to use or describe the single Mộc route.
- Added `tests/moc-orchestrator-contract.test.mjs`; updated legacy Hybrid tests to verify forwarding rather than retired three-tier behavior.

### Files changed
- `js/ai/moc-master.js`
- `js/ai/master.js`
- `js/ai/moc-hybrid.js`
- `js/ai.js`
- `js/ask-dao.js`
- `js/audit.js`
- `tests/master-agent-dispatch.test.mjs`
- `tests/moc-orchestrator-contract.test.mjs`
- `docs/AI_ROUTING_ARCHITECTURE.md`
- `docs/OPERATIONAL_ARCHITECTURE.md`

### Commit trail
- `a07a738` — moved production orchestration implementation into Mộc Master.
- `9f4c327` — replaced MasterAI implementation with compatibility facade.
- `6493806` — exported canonical Mộc API from `js/ai.js`.
- `5c7d0ab` — routed the search UI controller through Mộc.
- `4972084` — retired the independent Hybrid cache/router in favor of a forwarding adapter.
- `a8a19ca` — replaced tests for retired Hybrid tiers with single-dispatch contracts.
- `a262467` — added Mộc orchestrator contract tests.
- `07ca82a`, `608c937` — updated audit network validation and production dispatcher.
- `c91186a`, `f184422` — routed registered tasks through Mộc capabilities and source verification through RAG; hardened UI progress detection.
- `34b62e5`, `79d41cf`, `cd59f7c`, `748ffae` — updated architecture documentation.

### Validation
- Native Runtime: **success**, **102/102 JavaScript regression tests passed**, 0 failed; all JavaScript syntax checks, relative-import checks, native model source compilation, native CLI checks and capability-catalog validation passed. Run [47740924635](https://github.com/thandanh83-sys/van_hien/actions/runs/47740924635).
- Validate Data: **success**. Run [47740924671](https://github.com/thandanh83-sys/van_hien/actions/runs/47740924671).
- Deploy to GitHub Pages: **success**. Run [47740924750](https://github.com/thandanh83-sys/van_hien/actions/runs/47740924750).
- The generated `data/manifests/static-assets.json` includes both `js/ai/moc-master.js` and the compatibility facade `js/ai/master.js`.
- Two intermediate Runtime attempts exposed integration issues and were not treated as successful: capability adapters initially captured function references and blocked runtime instrumentation; this was corrected to resolve specialist methods at call time. The RAG contract test also still expected the retired Hybrid fallback and was updated to assert the centralized Mộc route. The final 102-test run above passed.
- The separate GitHub Pages build workflow for code SHA `8239ad7` was cancelled when a newer checkpoint-only commit superseded it; the repository's Deploy to GitHub Pages workflow for that code SHA succeeded.
- Browser-level interactive verification of catalogue search, Q&A, RAG evidence citations, multi-turn memory, loading/progress updates and stale-request suppression has not been performed in a real browser session. The JavaScript contracts and deploy workflow pass, but this does not establish full browser acceptance.
- Batch 2 implementation and CI validation are complete. Keep browser/UI acceptance explicitly open until those interactive flows are exercised; do not describe the whole UI as browser-verified.


## Completed batch: align application release metadata (2026-12-07)

### Finding
- The deployed HTML declared application version `1.3.2`, while root `VERSION` declared `1.3.0` and the PWA `manifest.json` declared `1.3.1`.
- The offline download module and Service Worker both declared `vandao-core-v1.3.1`. This is a separate offline-cache namespace, not the application release version; it was intentionally kept unchanged and checked for equality.

### Repair
- Set root `VERSION` to `1.3.2`, matching the existing runtime global and HTML app-version metadata.
- Set `manifest.json.version` to `1.3.2`.
- Added `tests/release-version-contract.test.mjs`:
  - Confirms the root release version, `window.VD_APP_VERSION`, HTML app-version metadata and PWA manifest version are identical.
  - Confirms the offline download cache name and Service Worker offline cache name remain identical.
- No application logic, data records, UI behavior or Service Worker cache version was changed.

### Files changed
- `VERSION`
- `manifest.json`
- `tests/release-version-contract.test.mjs`

### Commits
- `d99656bcadc85e367e82bd7009a7bed743f9bc64` — add release-version and offline-cache contracts.
- `bc3005259eb3e8d36b2cc6ceb19119ad8e4d483d` — align canonical `VERSION` to 1.3.2.
- `3d8b4473467ae2fa5b6305f2128e7f2e7b605cc2` — align PWA manifest to 1.3.2.

### Validation on code commit `3d8b4473467ae2fa5b6305f2128e7f2e7b605cc2`
- Native Runtime: **success**, **104/104 tests passed**, 0 failed. The two new release/offline cache contract tests passed.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/47741702012
- Validate Data: **success**.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/47741701991
- Deploy to GitHub Pages: **success**.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/47741702143

This batch closes the release metadata mismatch. Browser-level interaction acceptance remains open; these checks do not replace real browser testing.


## Completed batch: Mộc offline precache and deployment synchronization (2026-12-07)

### Findings
- `tools/update_manifests.py` scanned top-level AI modules, NLP and validators, but omitted the nested `js/ai/capabilities/` directory. The checked-in `static-assets.json` therefore did not include `capabilities/index.js`.
- The Service Worker fallback list was also missing the new Mộc startup dependency chain: `moc-master.js`, `capabilities/index.js`, `input-understanding.js`, `language-adaptation.js` and `agents/agent-semantics.js`.
- The automatic manifest workflow can update `data-version.json` using its Actions token. A normal push-triggered deploy alone does not guarantee that this bot-generated follow-up commit is published. The deploy workflow had no `workflow_run` trigger for successful manifest updates.

### Repairs
- `tools/update_manifests.py`: explicitly scan `js/ai/capabilities/*.js`; keep the Agent directory in its separate `js_agents` group.
- `data/manifests/static-assets.json`: register `./js/ai/capabilities/index.js`. The automatic manifest workflow subsequently refreshed the Git blob revision token in `data-version.json`.
- `sw.js`: add the five missing Mộc modules to `FALLBACK_ASSETS`.
- `.github/workflows/deploy.yml`: deploy again after a successful `Auto Update Manifests` workflow run; ignore failed manifest runs.
- `tests/offline-moc-manifest.test.mjs`: add contracts for generated manifest coverage, Service Worker fallback dependencies and the follow-up deployment trigger.

### Files changed
- `tools/update_manifests.py`
- `data/manifests/static-assets.json`
- `data/manifests/data-version.json` (generated by the manifest workflow)
- `sw.js`
- `.github/workflows/deploy.yml`
- `tests/offline-moc-manifest.test.mjs`

### Commits
- `10483d5ae8df630f771957dccfe4444cb53880b4` — include capability modules in the generated static manifest.
- `757e96d221dca46be11e58a864201cb206866b44` — add Mộc dependencies to Service Worker fallback.
- `996a106b88c9946cf712ac42925e2a2435f09140` — register capability index in static assets.
- `9baeb098074ef6ba0bd809ef8a322696240886b4` — add offline Mộc manifest regression tests.
- `c682fe6bac3d66bd8f3380f7f190323ab568ea2b` — automatic data-version token refresh.
- `bc69ce7919d1dd942657065a1fc9eb0f3ffff6fe` — deploy after successful manifest workflow.
- `5c953b47f707cf344c78d0e47505c44f42954680` — test the deployment workflow contract.
- `58bcc20f6a6617b612a5ec02f0523f4a033e0b59` — clarify manifest scanner coverage.

### Validation
For code checkpoint `58bcc20f6a6617b612a5ec02f0523f4a033e0b59`:
- Native Runtime: **success**, **107/107 tests passed**, 0 failed. The three new offline/deployment contracts passed.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/47742302634
- Validate Data (push): **success**.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/47742302638
- Auto Update Manifests: **success**.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/47742302644
- Validate Data (after manifest workflow): **success**.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/47742340325
- Deploy to GitHub Pages (push): **success**.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/47742302640
- GitHub Pages build/deployment: **success**.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/47742302196
- Deploy to GitHub Pages (after manifest workflow): **success**.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/47742340355

An intermediate Validate Data run failed because the checked-in static manifest had changed before its generated Git blob revision token was refreshed. The automatic manifest workflow refreshed that token; subsequent push and workflow-run validations passed. The intermediate failure is retained here rather than being represented as a clean uninterrupted run.

Browser-level interaction acceptance remains open. CI validates source contracts and build/deployment workflows; it does not yet prove the actual catalogue, Q&A/RAG, multi-turn Memory, progress, stale-request or offline interactions in a real browser.


## Đợt 1 — Batch 1: khôi phục hợp đồng tìm kiếm danh mục sau tích hợp Mộc (2026-12-07)

### Phát hiện
- `js/ask-dao.js` vẫn phân biệt hai kết quả UI theo hợp đồng `type === 'search'` và nhánh còn lại là hỏi đáp.
- `MocAI.processQuery()` sau đợt chuyển điều phối luôn trả `type: 'answered'` sau khi render, kể cả khi nguồn kết quả là `agent-guided-search`. Vì vậy controller không thể vào nhánh khôi phục bộ lọc/phân trang và gọi render danh mục.
- Khi một request cũ bị thay thế, controller cũng tiếp tục thay đổi trạng thái bộ lọc/phân trang dù kết quả đã bị đánh dấu `superseded`.

### Sửa chữa
- `js/ai/moc-master.js`: trả `{ type: 'search' }` cho nguồn `agent-guided-search` trước bước render câu trả lời AI; kết quả tìm kiếm tiếp tục được render bởi catalogue UI hiện hữu.
- `js/ask-dao.js`: bỏ qua request `superseded`, không để request cũ ghi đè trạng thái giao diện của request mới.
- `tests/moc-orchestrator-contract.test.mjs`: thêm kiểm thử hợp đồng phân biệt kết quả tìm kiếm danh mục với câu trả lời RAG.
- Không thay đổi API dispatch, ID dữ liệu, cấu trúc dữ liệu hoặc luồng RAG.

### Files changed
- `js/ai/moc-master.js`
- `js/ask-dao.js`
- `tests/moc-orchestrator-contract.test.mjs`

### Validation
- Native Runtime: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47744935507 (syntax/import checks và toàn bộ JavaScript regression tests đều thành công).
- Validate Data: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47744935539.
- Auto Update Manifests: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47744935490.
- Deploy to GitHub Pages: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47744935547; Pages build/deployment: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47744934906.
- Validate Data và Deploy follow-up sau manifest workflow: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47744971222 và https://github.com/thandanh83-sys/van_hien/actions/runs/47744971247.
- Kiểm thử tương tác trình duyệt cho tìm kiếm danh mục và trạng thái request cũ/mới vẫn còn mở.


## Đợt 1 — Batch 2: đồng bộ tài liệu kiến trúc với Mộc production orchestrator (2026-12-07)

### Phát hiện
- `docs/OPERATIONAL_ARCHITECTURE.md`, `js/runtime/README.md`, `runtime/README.md` và `README.md` còn mô tả MasterAI là bộ điều phối đang hoạt động hoặc đặt RAG dưới tuyến Hybrid cũ.
- README gốc còn hiển thị phiên bản 1.3.0 trong khi `VERSION` và PWA manifest đã được đồng bộ ở 1.3.2.

### Sửa chữa
- Đồng bộ mô tả luồng production thành `MocAI.processQuery() → MocAI.dispatch()`; ghi rõ MasterAI/AIDispatcher chỉ là alias tương thích.
- Ghi rõ Native RAG được gọi trong tuyến điều phối Mộc; `moc-hybrid.js` chỉ là adapter tương thích, không phải bộ điều phối/RAG độc lập.
- Cập nhật README theo phiên bản 1.3.2 và mô tả đúng vai trò của `moc-master.js` / `master.js`.
- Không thay đổi mã thực thi, API hoặc dữ liệu.

### Files changed
- `docs/OPERATIONAL_ARCHITECTURE.md`
- `js/runtime/README.md`
- `runtime/README.md`
- `README.md`

### Validation
- Trên commit tài liệu `a15a65ca3a1e6599518394f5bf6f135f4e9cf469`: Native Runtime **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47745055405; Validate Data **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47745055325; Auto Update Manifests **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47745055343.
- Deploy to GitHub Pages **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47745055351; Pages build/deployment **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47745054143; follow-up Validate Data/Deploy sau manifest workflow đều **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47745098683 và https://github.com/thandanh83-sys/van_hien/actions/runs/47745098735.
- Không có kiểm thử tương tác trình duyệt thực tế cho nhóm thay đổi tài liệu.


## Đợt 1 — Batch 3: gia cố truy xuất RAG trước bản ghi lỗi (2026-12-07)

### Phát hiện
- `DataHub.search()` lặp trực tiếp qua `STATE.GLOBAL_RECORDS || []` và truy cập `record.data` mà không xác nhận mảng, bản ghi hoặc data là object hợp lệ.
- Trường `desc` / `description` / `content` không phải chuỗi có thể làm lỗi lời gọi `replace()`, khiến RAG phải rơi về nhánh lỗi thay vì bỏ qua trường hỏng.
- Kết quả tìm kiếm lấy ID từ `item.id` thay vì ID đã được xác thực ở bản ghi index.

### Sửa chữa
- Chỉ duyệt mảng global records hợp lệ, lọc bản ghi có ID chuỗi và data object.
- Chuẩn hóa an toàn tiêu đề, tác giả, thể loại, tags và mô tả; trường không đúng kiểu được bỏ qua.
- Trả ID từ record index đã kiểm tra; giữ nguyên giới hạn top 3 và cách tính điểm tìm kiếm.
- Bổ sung kiểm thử malformed records và non-string text fields trong test RAG hiện có.
- Không thay đổi schema dữ liệu, ID hoặc hợp đồng `DataHub.search(query)`.

### Files changed
- `js/network/data-hub.js`
- `tests/rag-optional-moc.test.mjs`

### Validation
- Native Runtime: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47745224393; toàn bộ bước syntax/import và JavaScript regression tests thành công.
- Validate Data: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47745224514; Auto Update Manifests: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47745224472.
- Deploy to GitHub Pages: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47745224440; Pages build/deployment: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47745223605.
- Validate Data và Deploy follow-up sau manifest workflow: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47745263110 và https://github.com/thandanh83-sys/van_hien/actions/runs/47745263123.
- RAG retrieval và các tương tác trình duyệt vẫn cần kiểm thử thực tế trong đợt 2/3.


## Đợt 1 — Batch 4: đồng bộ thứ tự sinh system-map và offline revision manifest (2026-12-07)

### Phát hiện
- Workflow `.github/workflows/auto-update-manifests.yml` tạo `system-map.json` trước khi `update_manifests.py` cập nhật danh sách đường dẫn trong `data-version.json`.
- Khi thêm hoặc bỏ một file dữ liệu trong cùng lượt chạy, system map có thể ghi thiếu hoặc giữ thừa cạnh `tracks-revision-of`, dù manifest revision sau đó đã được cập nhật.
- Regression guard cũ chỉ xác nhận system map tồn tại và có file/edge; chưa đối chiếu đầy đủ các đường dẫn được version manifest theo dõi.

### Sửa chữa
- Đổi thứ tự: sinh static/data-version manifests trước; sau đó tạo system map từ danh sách cuối; chạy lại manifest generator để cập nhật Git blob SHA-1 của system map; cuối cùng chạy `build_data_map.py --check`.
- Bổ sung guard xác nhận mọi đường dẫn revision (trừ chính system-map) đều có file node và cạnh `tracks-revision-of` tương ứng.
- Bổ sung test workflow-order vào `tests/offline-moc-manifest.test.mjs`.
- Không thay đổi dữ liệu, ID, schema hoặc đường dẫn tài nguyên.

### Files changed
- `.github/workflows/auto-update-manifests.yml`
- `tests/offline-moc-manifest.test.mjs`

### Validation
- Native Runtime: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47745565708. Các bước kiểm tra cú pháp JavaScript, import tương đối, toàn bộ JavaScript regression tests, biên dịch native model và capability catalog đều thành công.
- Auto Update Manifests: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47745565692. Đã xác nhận hai lượt sinh manifest, tạo system map, làm mới blob token và kiểm tra graph đều thành công.
- Validate Data: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47745600560.
- Deploy to GitHub Pages: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47745565745; Pages build/deployment: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47745564924; follow-up Deploy sau manifest workflow: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47745600558.
- Đã kiểm tra trực tiếp manifest sau workflow: 216 đường dẫn trong data-version, 217 node trong system-map; không thiếu node hoặc cạnh `tracks-revision-of` cho bất kỳ đường dẫn versioned nào; static-assets đăng ký system-map.
- Kiểm thử trình duyệt thực tế cho offline, cache cũ/mới và phục hồi mạng vẫn thuộc phần tích hợp/kiểm định tiếp theo.


## Đợt 1 — Batch 5: bảo vệ tệp corpus khỏi đường dẫn output trùng nguồn (2026-12-07)

### Phát hiện
- `om0_preflight.py --json` có thể ghi báo cáo lên đúng tệp corpus hoặc `manifest.json` đã được kiểm tra, làm hỏng nguồn dữ liệu dù công cụ tự mô tả là read-only.
- `teacher_data_pipeline.py generate --append` có thể mở checkpoint hoặc prompt source ở chế độ append nếu người dùng đặt `--output` trùng đường dẫn đầu vào.

### Sửa chữa
- Thêm kiểm tra đường dẫn output của preflight: cấm ghi báo cáo bên trong thư mục corpus và cấm ghi đè corpus/manifest.
- Thêm kiểm tra output của teacher-data pipeline: cấm output trùng checkpoint hoặc prompt source sau khi resolve symlink/relative path.
- Thêm Python unittest cho các trường hợp trùng đường dẫn và cho phép output độc lập.
- Đưa unittest này vào workflow Native Runtime.
- Không thay đổi corpus, checkpoint, manifest dữ liệu hoặc nội dung sinh.

### Files changed
- `runtime/model/om0_preflight.py`
- `runtime/model/teacher_data_pipeline.py`
- `runtime/model/test_cli_path_safety.py` (test mới)
- `.github/workflows/validate-runtime.yml`

### Validation
- Native Runtime: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47745763473. Các bước kiểm tra cú pháp JavaScript, import, toàn bộ regression tests JavaScript, `compileall`, Python unittest path-safety, CLI và capability catalog đều thành công.
- Validate Data: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47745763453.
- Deploy to GitHub Pages: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47745763441; Pages build/deployment: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47745761818.
- Python unittest path-safety đã chạy trong workflow và toàn bộ bước đều thành công; không có thay đổi corpus, checkpoint, prompt source hoặc manifest dữ liệu.


## Đợt 1 — Batch 6: bắt buộc dấu thời gian kiểm duyệt cho dữ liệu teacher (2026-12-07)

### Phát hiện
- `teacher_data_pipeline.review_dataset()` luôn ghi `reviewed_by` và `reviewed_at` khi duyệt mẫu.
- Tuy nhiên, `_read_teacher_jsonl_documents()` chỉ yêu cầu người duyệt; một hàng `approved` thiếu ngày giờ hoặc có timestamp sai định dạng vẫn được đưa vào tập huấn luyện, làm mất khả năng truy vết quyết định duyệt.

### Sửa chữa
- Bắt buộc hàng `approved` có `reviewed_at` là timestamp ISO 8601 hợp lệ và có múi giờ.
- Giữ nguyên hành vi bỏ qua hàng `pending` và `rejected`.
- Bổ sung kiểm thử cho timestamp thiếu, timestamp không có múi giờ, hàng hợp lệ và trạng thái chưa duyệt.
- Không sửa bất kỳ corpus, teacher sample, checkpoint hoặc manifest hiện có.

### Files changed
- `runtime/model/om0_training.py`
- `runtime/model/test_teacher_data_validation.py` (test mới)

### Validation
- Native Runtime: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47746017138. Đã chạy thành công toàn bộ JavaScript regression tests, `compileall`, Python unittest path-safety + teacher-data validation, CLI và capability catalog.
- Validate Data: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47746017171.
- Deploy to GitHub Pages: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47746017195; Pages build/deployment: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47746016829.
- Regression tests xác nhận mẫu `approved` thiếu timestamp hoặc timestamp không có múi giờ bị từ chối; mẫu có timestamp ISO 8601 hợp lệ được chấp nhận; `pending` và `rejected` tiếp tục bị loại khỏi dữ liệu huấn luyện.


## Đợt 1 — Batch 7: khóa đường dẫn checkpoint khỏi corpus và manifest mặc định (2026-12-07)

### Phát hiện
- CLI chỉ so sánh output với `--data` và `--manifest` được truyền tường minh; khi bỏ `--manifest`, đường dẫn mặc định `manifest.json` không nằm trong danh sách bảo vệ.
- Hàm `train(args)` có thể được gọi trực tiếp qua API Python mà không đi qua `validate_train_args()`, nên lớp bảo vệ chỉ đặt ở CLI chưa đủ.
- Với corpus dạng thư mục, đặt checkpoint bên trong thư mục nguồn có thể làm lẫn tài nguyên huấn luyện và đầu ra mô hình.

### Sửa chữa
- Tạo một kiểm tra đường dẫn dùng chung trong module training: bảo vệ corpus file, manifest tường minh hoặc mặc định và toàn bộ thư mục corpus.
- Gọi kiểm tra tại cả CLI và đầu vào lõi `train(args)`; giữ tương thích signature và các tham số hiện tại.
- Mở rộng Python unittest cho corpus thư mục, corpus file, manifest mặc định, manifest tường minh và output hợp lệ bên ngoài nguồn.
- Không sửa corpus, manifest, checkpoint hoặc dữ liệu hiện có.

### Files changed
- `runtime/model/om0_training.py`
- `runtime/model/openmind_lm.py`
- `runtime/model/test_cli_path_safety.py`

### Validation
- Lượt CI đầu tiên phát hiện sai thứ tự ưu tiên thông báo trong kiểm thử manifest mặc định; guard vẫn từ chối output, nhưng thông báo directory xuất hiện trước thông báo manifest. Đã đổi thứ tự kiểm tra để ưu tiên đường dẫn corpus/manifest trùng khớp chính xác.
- Native Runtime sau sửa: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47746274804. JavaScript regression suite, Python `compileall`, toàn bộ path-safety unittests, CLI và capability catalog đều thành công.
- Validate Data: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47746274741.
- Deploy to GitHub Pages: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47746274713; Pages build/deployment: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47746273730.
- Đã xác nhận CLI và lời gọi trực tiếp `train(args)` cùng áp dụng một quy tắc đường dẫn; corpus thư mục, corpus file, manifest mặc định/tường minh đều được bảo vệ.


## Đợt 1 — Batch 8: bảo vệ đầu ra đánh giá khỏi checkpoint, corpus và manifest (2026-12-07)

### Phát hiện
- Lệnh `evaluate --output` chỉ chặn đường dẫn trùng checkpoint, corpus và manifest khi `--manifest` được truyền tường minh.
- Khi dùng manifest mặc định, báo cáo có thể ghi đè `manifest.json`; đầu ra đặt trong thư mục corpus cũng có thể làm thay đổi nguồn đánh giá.
- Hàm `evaluate_command(args)` có thể được gọi trực tiếp, nên chỉ kiểm tra ở CLI không bảo vệ đầy đủ API Python.

### Sửa chữa
- Thêm helper dùng chung bảo vệ checkpoint, corpus file, manifest mặc định/tường minh và toàn bộ thư mục corpus.
- Áp dụng guard ở cả `validate_evaluate_args()` và `evaluate_command()`.
- Bổ sung unittest cho đường dẫn mặc định, đường dẫn tường minh, output trong corpus và output độc lập hợp lệ.
- Giữ nguyên chữ ký lệnh CLI, cấu trúc manifest và dữ liệu đánh giá.

### Files changed
- `runtime/model/om0_training.py`
- `runtime/model/openmind_lm.py`
- `runtime/model/test_cli_path_safety.py`

### Validation
- Native Runtime: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47746423984. Toàn bộ JavaScript regression tests, Python `compileall`, path-safety unittests, CLI và capability catalog đều thành công.
- Validate Data: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47746423820.
- Deploy to GitHub Pages: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47746423881; Pages build/deployment: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47746422844.
- Regression tests xác nhận báo cáo đánh giá không thể ghi đè checkpoint, corpus hoặc manifest mặc định/tường minh, và không thể được ghi vào bên trong thư mục corpus; đường dẫn output độc lập vẫn hợp lệ.


## Đợt 1 — Batch 9: không làm mất phản hồi khi tìm kiếm rỗng (2026-12-07)

### Phát hiện
- MocAI.processQuery() phân loại mọi kết quả có source: 'agent-guided-search' thành type: 'search', kể cả khi meta rỗng.
- ask-dao.js nhận type: 'search' sẽ gọi fallbackRenderFn() để dựng lại danh mục, làm mất câu trả lời báo không tìm thấy dữ liệu của Mộc.

### Sửa chữa
- Chỉ trả type: 'search' khi meta là mảng có ít nhất một bản ghi.
- Kết quả tìm kiếm rỗng được render như câu trả lời của Mộc; giữ nguyên kết quả tìm kiếm có dữ liệu và hợp đồng UI hiện tại.
- Bổ sung kiểm thử cho cả nhánh có kết quả và nhánh rỗng.

### Files changed
- js/ai/moc-master.js
- tests/moc-orchestrator-contract.test.mjs

### Validation
- Native Runtime: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47749519104.
- Validate Data: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47749519123.
- Auto Update Manifests: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47749519101.
- Deploy to GitHub Pages: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47749519173.

### Commit
- 3a564d66cb86be2a87bfbf3d45993c47dd522393 — fix(moc): preserve empty search results in UI.


## Đợt 1 — Batch 10: kiểm định an toàn bản ghi tác phẩm và tác giả (2026-12-07)

### Phát hiện
- auditWorks() và auditAuthors() bỏ qua bản ghi thiếu ID, khiến báo cáo không thể hiện dữ liệu chỉ mục không hợp lệ.
- Hai hàm giả định data.content luôn là chuỗi; JSON sai kiểu có thể làm lỗi toàn bộ lượt kiểm định.
- audit.js gán trực tiếp các hàm lên window, khiến module không thể được import trong môi trường Node để kiểm thử.

### Sửa chữa
- Ghi nhận bản ghi thiếu ID hoặc ID không hợp lệ thành lỗi kiểm định.
- Xác nhận JSON chi tiết là object và chỉ xử lý content khi là chuỗi.
- Chỉ gắn API chẩn đoán lên window khi môi trường trình duyệt tồn tại.
- Bổ sung test cho dữ liệu malformed và thiếu ID.

### Files changed
- js/audit.js
- tests/audit-diagnostics.test.mjs (test mới)

### Commit
- 2c0d11ec446cac871a235d29d2545044036dab81 — fix(audit): handle malformed records safely.


## Đợt 1 — Batch 11: không báo khỏe mạnh khi manifest tài nguyên sai (2026-12-07)

### Phát hiện
- Khi không tải hoặc parse được static-assets.json, auditStaticFiles() chỉ ghi console mà trả missingFiles: [].
- Cấu trúc nhóm đường dẫn sai kiểu có thể bị bỏ qua hoặc làm dừng lượt kiểm định; countDiagnosisErrors() không nhận được lỗi manifest.

### Sửa chữa
- Kiểm tra manifest phải là object và từng nhóm đường dẫn phải là mảng.
- Bỏ qua đường dẫn không phải chuỗi hợp lệ nhưng ghi nhận thành lỗi.
- Khi manifest không tải/parse được hoặc sai cấu trúc, thêm lỗi vào missingFiles để tổng kiểm định không thể báo 0 lỗi giả.
- Bổ sung test cho manifest có nhóm css sai kiểu và xác nhận lỗi được tính vào tổng.

### Files changed
- js/audit.js
- tests/audit-diagnostics.test.mjs

### Commit
- f38eb9751711127c2b487ed889824edacee7f37d — fix(audit): count invalid static asset manifests.


## Đợt 1 — Batch 12: đưa lỗi IndexedDB vào tổng chẩn đoán (2026-12-07)

### Phát hiện
- auditDictionaryDB() chỉ ghi lỗi IndexedDB ra console, không trả kết quả có cấu trúc.
- runFullDiagnosis() không đưa lỗi từ điển vào countDiagnosisErrors(); hệ thống có thể kết luận không có lỗi dù kiểm định IndexedDB thất bại.

### Sửa chữa
- auditDictionaryDB() trả { count, errors }; trạng thái từ điển trống vẫn là cảnh báo, không tự động tính lỗi.
- Bổ sung dictionaryResult vào countDiagnosisErrors() và luồng runFullDiagnosis().
- Bổ sung test xác nhận lỗi đọc IndexedDB được tính vào tổng.

### Files changed
- js/audit.js
- tests/audit-diagnostics.test.mjs

### Commit
- 7e206e06544c3ca40a39aa4153136ae6e3526854 — fix(audit): include dictionary failures in health summary.


## Đợt 1 — Batch 13: không để BroadcastChannel giữ tiến trình Node sống sau import (2026-12-07)

### Phát hiện
- Node.js 22 cung cấp global BroadcastChannel. Module js/network/bus.js khởi tạo channel ngay khi import, kể cả ngoài trình duyệt.
- Khi test import audit.js, chuỗi import network/index.js mở BroadcastChannel nhưng môi trường Node không có window.beforeunload để đóng channel. Node test runner vì vậy không kết thúc tiến trình sau khi test xong.
- Lượt CI trước bị giữ ở bước JavaScript regression tests; chưa có kết quả kết luận cho các commit kiểm định audit trước đó.

### Sửa chữa
- Chỉ tạo BroadcastChannel khi window tồn tại; môi trường Node/native không mở adapter liên-tab.
- Giữ nguyên hành vi BroadcastChannel trong trình duyệt và fallback localStorage hiện có.
- Bổ sung test xác nhận VDBus không mở BroadcastChannel khi import ngoài browser.

### Files changed
- js/network/bus.js
- tests/audit-diagnostics.test.mjs

### Validation tích lũy cho Batch 10–13
- Native Runtime: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47750105627. Bao gồm kiểm tra cú pháp JS, import tương đối, 115/115 JavaScript tests passed, Python compileall, Python path-safety/teacher-data unittests, CLI và capability catalog.
- Validate Data: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47750105565.
- Auto Update Manifests: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47750105682.
- Deploy to GitHub Pages: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47750105655.
- Lưu ý: công cụ duyệt web không truy cập trực tiếp được URL Pages trong lượt kiểm tra này; kết quả Deploy workflow thành công không được diễn giải thành xác nhận độc lập rằng trình duyệt người dùng đã tải được trang.

### Commit
- 447bbe5355f72a4b773c3835968e1fb4375d1deb — fix(network): avoid Node BroadcastChannel leak.


## Đợt 1 — Batch 14: kiểm tra tích hợp Mộc, RAG, Memory, Search, Verification, Output và UI (2026-12-07)

### Phạm vi rà soát
- Đối chiếu luồng điều phối Mộc với API tương thích của MasterAI/AIDispatcher, MocAI.dispatch(), MocAI.processQuery() và cầu nối js/ask-dao.js.
- Rà soát hủy truy vấn cũ, chống render phản hồi lỗi thời, và điều kiện ghi bộ nhớ sau truy vấn.
- Rà soát tuyến RAG: phân biệt kết quả rỗng với lỗi truy xuất, chuyển ngữ cảnh hội thoại, tải metadata/nội dung chi tiết và xác minh ID bằng chứng.
- Rà soát tìm kiếm metadata có cấu trúc, lọc dữ liệu malformed, điều hướng sâu, phân trang năm mục và Service Worker/offline cache.
- Rà soát OutputAI/InsightValidator và sanitizer theo allowlist; dữ liệu động được escape hoặc sanitize trước khi đưa vào HTML.
- Rà soát native assistant: memory scope/actor, ghi đồng thời, worker protocol, startup timeout, abort và fallback khi memory lỗi.

### Phát hiện và xử lý
- CI trên snapshot trước đó có 2 test thất bại do fixture dùng tên chung “Tác phẩm A/B” và câu hỏi không chứa token đủ nhận diện. Không hạ tiêu chuẩn truy xuất bằng chứng; cập nhật fixture sang tên tác phẩm cụ thể và truy vấn đúng tên.
- Không thay đổi logic khớp bằng chứng để làm xanh test; quy tắc whole-token/whole-phrase được giữ nguyên.
- Không thay đổi API công khai của Mộc, MasterAI/AIDispatcher, ask-dao hoặc DataHub trong batch này.

### Files changed
- tests/moc-core.test.mjs

### Validation
- Native Runtime: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47770476768.
- JavaScript regression suite: 162/162 passed, 0 failed.
- Kiểm tra cú pháp JavaScript và import tương đối: success.
- Python compileall, path-safety/teacher-data unittests, CLI và capability catalog: success.
- Validate Data: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47770476813.
- Deploy to GitHub Pages: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47770476887.
- Không xác nhận kiểm thử trình duyệt thực tế từ workflow deploy; URL Pages không truy cập được bằng công cụ kiểm tra trong lượt này.

### Commit
- 3f4d64709c50b4e6f270941d62c6d4f5cf336ff0 — test(moc): use identifiable titles in evidence fixtures.


## Kết luận lịch sử — phạm vi mã nguồn tại snapshot 3f4d (2026-12-07)

### Phạm vi đã rà soát
- Điều phối Mộc và hợp đồng API với MasterAI/AIDispatcher, ask-dao.js và các luồng UI.
- RAG, DataHub, metadata có cấu trúc, hội thoại nhiều lượt và bộ nhớ cục bộ.
- Tìm kiếm, hủy truy vấn lỗi thời, điều hướng sâu, phân trang và cập nhật giao diện.
- Kiểm chứng bằng chứng/trích dẫn, OutputAI, InsightValidator và HTML sanitizer.
- Native assistant, memory serialization, worker protocol, timeout, abort và xử lý lỗi bộ nhớ.
- Offline cache, Service Worker, manifest tài nguyên, phiên bản phát hành và các workflow xác thực/triển khai.

### Kết quả chốt
- Trạng thái mã nguồn được kiểm tra: commit 3f4d64709c50b4e6f270941d62c6d4f5cf336ff0.
- JavaScript regression tests: 162/162 passed, 0 failed.
- JavaScript syntax và relative import checks: success.
- Python compileall, native path-safety/teacher-data tests, CLI và capability catalog: success.
- Validate Data: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47770476813.
- Deploy to GitHub Pages: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47770476887.
- Native Runtime: success — https://github.com/thandanh83-sys/van_hien/actions/runs/47770476768.
- Checkpoint tổng hợp đã được cập nhật trên main. Commit checkpoint: 96e1c7d78dde8c32f7d0207b9dc656592a094e59.

### Giới hạn và ranh giới nghiệm thu
- Tại snapshot này, không có lỗi CI hoặc lỗi mã nguồn đã xác định còn mở trong phạm vi module/test được ghi nhận; không suy rộng kết luận này sang toàn bộ repository.
- Không coi workflow Deploy là kiểm thử tương tác trình duyệt; xác minh trực tiếp trên thiết bị desktop/mobile, offline thực tế và hành vi sau cập nhật cache thuộc Đợt 2.
- Batch kiểm thử tại snapshot này đã hoàn tất trong phạm vi được ghi nhận; không chứng minh mọi file trong repository đã được rà soát. Trạng thái Đợt 1 hiện hành được quyết định bởi các batch cập nhật phía dưới. Đợt 2 chưa được khởi động trong checkpoint này.


## Đợt 1 — Batch 15: đối chiếu inventory và hiệu chỉnh ranh giới kết luận (2026-12-07)

### Baseline repository hiện tại
- Nhánh: `main`.
- Commit trước khi cập nhật checkpoint này: `5348bb8ac6782876ee0ce6335abc497c4b6d29a0`.
- Recursive Git tree: **391 entries, 365 blobs, 26 trees, truncated=false**.
- Phân loại blob theo phần mở rộng: 219 JSON, 56 JS, 31 MJS, 17 Python, 9 YAML, 5 CSS, 1 HTML, 2 TXT, 1 JSONL và các tài nguyên hình ảnh/font/biểu tượng.
- Checkpoint trước đó ghi inventory 374 entries / 349 blobs ở một snapshot cũ; không được dùng con số đó làm inventory hiện tại.

### Phạm vi đối chiếu trong batch
- Đọc và đối chiếu 9 workflow YAML: audit metadata/content, split authors/works, update manifests, deploy, normalize data, validate data và validate runtime.
- Rà soát các công cụ Python trong `tools/` và các luồng kiểm soát đường dẫn/corpus của OM-0 ở mức đọc mã nguồn có chọn lọc.
- Xác nhận workflow hiện có các bước syntax/import checks, JavaScript regression suite, Python compileall, path-safety/teacher-data unittests, CLI và data validation.
- Các kết quả CI hiện có trên commit `5348bb8ac6782876ee0ce6335abc497c4b6d29a0`: Deploy to GitHub Pages, Validate Data và Pages build/deployment đều success. Đây là kết quả của workflow đã chạy trên commit đó, không phải lượt chạy mới do batch này khởi tạo.

### Kết quả và giới hạn
- Trong phần workflow và Python được đối chiếu ở batch này, chưa xác nhận được lỗi cần sửa với bằng chứng đủ mạnh; không tạo thay đổi mã nguồn chỉ để tạo commit.
- Việc kiểm kê tree không đồng nghĩa đã đọc/kiểm toán nội dung của mọi blob.
- Kết luận rà soát mã nguồn ở Batch 14 chỉ áp dụng cho phạm vi module và kiểm thử được liệt kê tại Batch 14; không được diễn giải thành xác nhận rằng toàn bộ 365 blob đã được đọc độc lập.
- Các tệp dữ liệu JSON, tài nguyên nhị phân, HTML/CSS và các module chưa có nhật ký đọc đầy đủ vẫn phải được đối chiếu theo danh mục file. Không đánh dấu Đợt 1 hoàn tất chỉ dựa trên số lượng CI xanh.

### Trạng thái sau Batch 15
- Đợt 1: **đang thực hiện — chưa đủ bằng chứng nghiệm thu toàn repository**.
- Đợt 2: chưa bắt đầu.
- Đợt 3: chưa bắt đầu.

## Đợt 1 — Batch 16: đối chiếu repo thử nghiệm và sửa năng lực chuyển ngữ giả (2026-12-07)

### Baseline và inventory
- Source `van_hien`, branch `main`, code commit trước checkpoint update: `122846a47aff300ffc6b96bb2ec23c19a8683ab8`.
- Recursive tree của source: **391 entries, 365 blobs, 26 trees, truncated=false**.
- Trial `thunghiem`, branch `main`, HEAD được đối chiếu: `7761a78463ddf1715591adbca308cecf71c92852`; recursive tree: **387 entries, 357 blobs, 30 trees, truncated=false**.

### Kết quả so sánh source và trial
- Có 303 blob path dùng chung; 248 blob giống hệt và 55 blob khác nội dung.
- Trong 217 file dưới `data/` dùng chung: **213 giống hệt**, 4 khác gồm `data/ai/capability-catalog.json`, `data/manifests/data-version.json`, `data/manifests/static-assets.json`, `data/manifests/system-map.json`.
- Trong 30 file JavaScript dùng chung: 7 giống hệt, **23 khác nội dung**. Ngoài ra source có 25 file JS chỉ source có và trial có 25 file JS chỉ trial có; nhiều đường dẫn facade/core/platform/UI đã được tái cấu trúc.
- Không thay thế nguyên repository bằng trial và không chép nguyên các module khác cấu trúc. Mọi phần chuyển sang source phải được điều chỉnh theo API, đường dẫn và kiểm thử hiện hành.

### Kiểm tra dữ liệu
- `data/manifests/system-map.json` hiện ghi **217 file, 235 record, 890 cạnh, 23 tham chiếu chưa liên kết cá nhân**.
- Đã đọc toàn bộ 23 mục chưa liên kết: tất cả đều có loại `collective-or-anonymous-attribution`, gồm quy thuộc dân gian, khuyết danh hoặc nhiều tác giả; đây là quan hệ tác giả tập thể/không xác định có chủ đích, không phải 23 liên kết tệp bị thiếu.
- Validate Data trên commit trước batch này đã success: run `47779580963`. Kết quả này là kiểm tra cấu trúc/dữ liệu tự động, không thay thế thẩm định nguồn gốc học thuật từng câu trích dẫn.

### Phát hiện và sửa chữa
- `js/ai/agents/translation.js` trước đây dùng từ điển mini và fallback pseudo-English `[Translated] ...`, dù không có bộ dịch offline được kiểm chứng.
- Thay phần giả lập bằng phản hồi trạng thái `limited`; không tự tạo bản dịch, không gọi API ngoài; giữ method `translate(input)`, agent key `translation`, intent `translate-work` và đường định tuyến hiện hữu.
- Bổ sung kiểm thử tích hợp xác nhận Mộc trả `source: capability-limited`, `status: limited` và không còn helper `_mockTranslateText`.
- Files changed: `js/ai/agents/translation.js`, `tests/master-agent-dispatch.test.mjs`.
- Commits: `8d336ab47c5c3c3178223937e4e577c21d015e78` (implementation), `122846a47aff300ffc6b96bb2ec23c19a8683ab8` (regression test).

### Đối chiếu kiểm thử trial — giới hạn
- Checkpoint của trial báo 155 JavaScript tests và Browser E2E success trên SHA `3fc09a204fb62c968e43591f78bf38b157e74c18`; không được coi đó là kết quả trên HEAD trial `7761a...` hoặc trên source.
- Checkpoint trial cũng ghi rõ semantic review từng file và offline download/cancel/clear end-to-end chưa hoàn tất. Vì vậy trial là nguồn tham khảo có ích, không phải chứng nhận nghiệm thu hoàn chỉnh.

### Validation source tại thời điểm ghi nhận
- Trên source commit `122846a47aff300ffc6b96bb2ec23c19a8683ab8`, các workflow mới đang chạy/chờ:
  - Native Runtime: run `47780555869` — in progress.
  - Validate Data: run `47780555901` — in progress.
  - Deploy: run `47780556036` — pending.
  - Pages build/deployment: run `47780554896` — pending.
- Không ghi nhận các workflow này là success cho đến khi trạng thái cuối được xác minh.

### Trạng thái sau Batch 16
- Đợt 1: **đang thực hiện — chưa đủ bằng chứng nghiệm thu toàn repository**.
- Đợt 2: chưa bắt đầu.
- Đợt 3: chưa bắt đầu.

## Đợt 1 — Batch 17: tái sử dụng kết quả phân tích khi định tuyến RAG (2026-12-07)

- `MocAI` đã phân tích câu hỏi trước khi gọi RAG nhưng `RagEngine.isQuestion()` bỏ qua đối số phân tích và tự parse lại.
- Sửa signature thành `isQuestion(input, parsedInput = null)`; dùng đối tượng đã parse nếu hợp lệ, vẫn giữ tương thích với mọi lời gọi một tham số.
- Thêm regression test buộc parser không được gọi lần hai khi Mộc đã truyền intent.
- Commits: `aff0256782a69a6031e36050b9984fb97b025eb7`, `48b48b949d30dd7e33c75083311e74845acacd5c`.
- Đối chiếu trial: không sao chép cách trial `RagEngine.retrieve()` nuốt lỗi truy xuất thành mảng rỗng; source hiện vẫn phân biệt lỗi truy xuất với trường hợp không có bằng chứng, để không biến lỗi hệ thống thành câu trả lời “không tìm thấy”.

## Đợt 1 — Batch 18: rà soát HTML/CSS và sửa khả năng tiếp cận (2026-12-07)

### Static audit
- Rà soát `index.html` và 5 stylesheet: `base.css`, `components.css`, `layouts.css`, `reader.css`, `variables.css`.
- HTML có 68 ID, không có ID trùng; 2 ảnh đều có thuộc tính `alt`; các tham chiếu tài nguyên cục bộ đã được đối chiếu với Git tree.
- CSS có 36 custom properties được khai báo, 24 biến được sử dụng, không có biến `var(--...)` chưa khai báo; ngoặc khối CSS cân bằng ở cả 5 file.
- Không tìm thấy cơ chế theme tối trong CSS/JS, trong khi metadata lại quảng bá `color-scheme: light dark`. Sửa metadata thành light-only và đồng bộ `theme-color` với `manifest.json`.
- Bỏ `maximum-scale=1` và `user-scalable=no` khỏi viewport để không khóa phóng to bằng cử chỉ.
- Bổ sung regression tests cho viewport zoom và tính nhất quán color-scheme/PWA manifest.
- Một lượt CI ban đầu bắt lỗi escape kép trong regex của test viewport; đã sửa trong commit `17c1918362db43527bcafe97423a3b68b9ba6c18`. Không ghi nhận lỗi runtime từ bản sửa giao diện.
- Commits: `a7d59b7c940882c4c656e8e54a5d08b3fac2b9a4`, `58f68ca9013d9c68940856426e97fc50d8264a78`, `0e1e14f05d313ce899d1536f81257a26f30302eb`, `443165c7afb6e258d9d2459da446066d4df7f4fa`, `17c1918362db43527bcafe97423a3b68b9ba6c18`.

## Đợt 1 — Batch 19: chuyển luồng phân tích giao diện qua Mộc (2026-12-07)

- Bổ sung các API công khai `MocAI.analyzePoem()`, `MocAI.analyzeWork()`, `MocAI.calculateFortune()`, `MocAI.synthesizeFortune()`.
- `main.js` dùng các API Mộc cho phân tích thơ người dùng nhập và luồng tác phẩm/chiêm nghiệm; bỏ import trực tiếp `KhucTanThuongAgent`, `GoiMoAgent`, `AgentRegistry`, `MasterAI`, `AIDispatcher` cùng các helper không dùng.
- Các export legacy ở `ai.js` không bị xóa; API tương thích cũ vẫn được giữ.
- Thêm kiểm thử hợp đồng xác nhận giao diện gọi qua Mộc và Mộc điều phối các capability chuyên môn.
- Commits: `ea8d883b2f310fbd5aa574f68c0699a607142865`, `d33f634dd2d5c48c55f24f0e5f31e7b4c723b615`, `780a9981f5c6728b97e5826eca01cfcc74d3c960`.

### Validation follow-up trên code commit 780a998
- Native Runtime run `47781678202`: **success**. Các bước syntax, relative imports, toàn bộ JavaScript regression tests, compile native model, path-safety, CLI và capability catalog đều success.
- Validate Data run `47781703446`: **success**; các bước detail structure, metadata, content audit, integrity và generated data-system map đều success.
- Deploy to GitHub Pages run `47781759415`: **success**.
- Auto Update Manifests run `47781670439` trên commit trước đó trong cùng batch: **success**.
- Các kết quả này xác nhận các workflow tự động trên code commit 780a; chưa thay thế kiểm thử trình duyệt thực tế hoặc kiểm tra hành vi offline end-to-end.

### Trạng thái Đợt 1 sau Batch 19
- Đợt 1: **đang thực hiện — chưa đủ bằng chứng nghiệm thu toàn bộ repository**.
- Các phần còn lại gồm rà soát đầy đủ các JS/MJS chưa có biên bản theo từng file; hoàn tất kiểm toán 17 file Python ngoài nhóm tools đã đọc; rà soát ngữ nghĩa/provenance của dữ liệu và các tài sản nhị phân; đối chiếu hợp đồng capability/system-module còn khác giữa source và trial.
- Đợt 2 và Đợt 3: chưa bắt đầu.

## Đợt 1 — Batch 20: kiểm toán native model runtime và giới hạn sinh token (2026-12-07)

### Phạm vi
- Rà soát 9 file trong `runtime/model/`: preflight, model, training, worker, CLI, teacher-data pipeline, server stub và hai nhóm kiểm thử.
- Đối chiếu đường chạy: `openmind_lm.py` là CLI cục bộ; `om0_worker.py` trao đổi qua stdin/stdout; `om0_server.py` là stub deprecated và không mở HTTP inference server.
- Rà soát path-safety, corpus manifest/provenance, quyền sử dụng dữ liệu, kiểm tra hash, atomic checkpoint, split train/validation theo document và các điều kiện human-review của teacher data.

### Phát hiện và sửa chữa
- Phát hiện `openmind_lm.py generate` chưa giới hạn trên cho `--max-new-tokens`, trong khi worker và teacher pipeline đã giới hạn 4096; `OpenMindDecoderLM.generate()` cũng chưa có giới hạn chung.
- Thêm `MAX_GENERATION_TOKENS = 4096` làm giới hạn dùng chung; áp dụng cho model API, CLI, worker và teacher pipeline.
- Thêm `validate_generate_args()` và ba unit tests: từ chối vượt trần, từ chối boolean giả dạng integer, chấp nhận đúng mức trần.
- Giữ nguyên giao thức stdin/stdout, CLI command names và các tham số hiện có trong giới hạn hợp lệ.
- Files changed: `runtime/model/om0_model.py`, `openmind_lm.py`, `om0_worker.py`, `teacher_data_pipeline.py`, `test_cli_path_safety.py`.
- Commits:
  - `aaed8137ed3c84042f0f89994ca5fc2a2bd378db`
  - `b00a40905a698248392d5ea743d8a103bf70c733`
  - `8d2e19719d2172d196d2ec3db584a65d01242828`
  - `3350555f8e66cbf2685568b20a7f469e0ea2ae69`
  - `f41eda1b67b7d1f84fee624aae72f8677512bd95`
  - `c4c0a9b82eccb9d0fbb31a6685a98d2fd0ace295`

### Validation trên code commit c4c0a9b
- Native Runtime run `47782346084`: **success**; syntax JS, relative imports, toàn bộ JavaScript regression tests, Python compile, native model path-safety tests, CLI và capability catalog đều success.
- Validate Data run `47782346080`: **success**.
- Deploy to GitHub Pages run `47782346071`: **success**.
- Pages build/deployment event run `47782345017`: pending tại thời điểm ghi nhận; deploy workflow đã success.

### Trạng thái Đợt 1 sau Batch 20
- Đợt 1: **đang thực hiện — chưa đủ bằng chứng nghiệm thu toàn bộ repository**.
- Đã rà soát các workflow, nhóm tools Python và native model runtime; vẫn còn các JS/MJS chưa có biên bản theo từng file, kiểm toán ngữ nghĩa/provenance của dữ liệu, và tài sản nhị phân chưa được kiểm tra nội dung/hiển thị.
- Đợt 2 và Đợt 3: chưa bắt đầu.

## Đợt 1 — Batch 21: hoàn tất rà soát các path JS/MJS còn thiếu biên bản (2026-12-07)

### Phạm vi bổ sung
- Đối chiếu danh sách 87 file `.js/.mjs` với các path đã được ghi trong checkpoint; 13 path trước đó chưa có dấu vết review rõ ràng đã được mở và kiểm tra trong batch này.
- Source module: `js/ai/skills-engine.js`.
- Test/runtime paths: `runtime/assistant.test.mjs`, `tests/accordion-request-race.test.mjs`, `tests/audit-diagnostics.test.mjs`, `tests/data-hub-rag-search.test.mjs`, `tests/history-attribution-status.test.mjs`, `tests/html-sanitizer.test.mjs`, `tests/memory-dialogue-literary.test.mjs`, `tests/moc-core-v2.test.mjs`, `tests/rag-context-forwarding.test.mjs`, `tests/service-worker-cache.test.mjs`, `tests/skills-engine.test.mjs`, `tests/master-skill-registry.test.mjs`.
- Rà soát các biên: memory scope/actor, worker line protocol và timeout, request race, diagnostic error counting, authorship status, sanitizer allowlists, RAG error-vs-empty, cache lifetime, evidence calibration và calculator không dùng `eval`.

### Phát hiện và sửa chữa
- `skills-engine.js` còn mô tả `MasterAI` là bộ điều phối duy nhất, không còn đúng với kiến trúc production hiện tại.
- Đổi boundary wording sang Mộc; giữ nguyên tên `MasterAI` ở facade/test tương thích.
- Sửa `master-skill-registry.test.mjs` để xác nhận `MocAI` là object canonical và `MasterAI` là alias nghiêm ngặt cùng object.
- Cập nhật `AI_ROUTING_ARCHITECTURE.md` và `OPERATIONAL_ARCHITECTURE.md` để ghi nhận các API Mộc mà `main.js` hiện dùng, đồng thời loại bỏ cách diễn đạt như thể còn một tuyến MasterAI riêng.
- Files changed: `js/ai/skills-engine.js`, `tests/master-skill-registry.test.mjs`, `docs/AI_ROUTING_ARCHITECTURE.md`, `docs/OPERATIONAL_ARCHITECTURE.md`.
- Commits:
  - `2ec9062d2810b0c574288778b1bd1f36d745c231`
  - `7082841d46e29b7cd1b3713272a91a10143d3f10`
  - `063db4551bc06c5be3b5b76f7ef6763d183666ea`
  - `66cb6ad6cc111b1d374f1c8dd037204df3fa2950`

### Validation trên code commit 7082841
- Native Runtime run `47782741127`: **success**; JavaScript syntax/import checks, toàn bộ regression suite, native Python compile, path-safety tests, CLI và capability catalog đều success.
- Validate Data run `47782796628`: **success**.
- Deploy run `47782796550`: **success**.
- Pages build/deployment run `47782739666`: **success**.
- Hai commit tài liệu sau đó (`063db45...`, `66cb6a...`) không đổi mã nguồn; Validate Data/Deploy/Pages cho HEAD tài liệu mới đang được chạy riêng.

### Trạng thái Đợt 1 sau Batch 21
- Đợt 1: **đang thực hiện — chưa đủ bằng chứng nghiệm thu toàn bộ repository**.
- 13 path còn thiếu dấu vết review đã được xử lý; điều này không đồng nghĩa toàn bộ 87 file JS/MJS đã được đọc line-by-line trong một lượt duy nhất.
- Còn lại: rà soát sâu các module JS/MJS theo từng file và các luồng chưa có test thực tế; semantic/provenance audit dữ liệu; kiểm tra nội dung và hiển thị tài sản nhị phân; đối chiếu capability/system-module khác biệt giữa source và trial.
- Đợt 2 và Đợt 3: chưa bắt đầu.

## Đợt 1 — Batch 22: quyền xóa trí nhớ hội thoại cục bộ (2026-12-07)

### Phát hiện
- `MemoryEngine` lưu lịch sử hội thoại, bài học và khoảng trống tri thức trong `localStorage`, có giới hạn số lượng/kích thước nhưng trước batch này chưa có API xóa rõ ràng hoặc nút xóa trong Cài đặt.
- Điều này khiến người dùng không có đường xóa riêng phần trí nhớ hội thoại mà không xóa toàn bộ dữ liệu offline hoặc dữ liệu trang khác.

### Sửa chữa
- Thêm `MemoryEngine.clear()`, chỉ xóa key `vandao_memory_v2`; không xóa bản nháp, dữ liệu offline hoặc storage khác.
- Thêm `MocAI.clearConversationMemory()` làm API duy nhất để giao diện yêu cầu xóa.
- Thêm nút `Xóa Trí Nhớ Hội Thoại` trong Cài đặt; yêu cầu xác nhận trước khi xóa và hiển thị kết quả.
- Cập nhật comment kiến trúc: Mộc lưu lượt hội thoại trước khi render.
- Thêm test xóa history/lessons/gaps và test hợp đồng xác nhận main UI gọi qua Mộc.
- Files changed: `js/ai/memory-engine.js`, `js/ai/moc-master.js`, `js/main.js`, `index.html`, `tests/memory-dialogue-literary.test.mjs`, `tests/master-agent-dispatch.test.mjs`.
- Commits:
  - `a5704f4998544924dc24fa6285521ea5df060abd`
  - `9a0c34a775ca6bacc1e277007c04443e3b063f52`
  - `9ae2db83b1e22ad68944695d54e2fea9609ee9f5`
  - `21a71d17b32250cff94ece8c28bc426675ad73ac`
  - `80fd01e8e371c275fde4b4e18acea50f220fb7c7`
  - `f903f843852489603d92ceceb52d4816699a1cf0`

### Validation trên code commit f903f84
- Native Runtime run `47783425645`: **success**; JavaScript syntax/import, toàn bộ regression suite, Python compile, native path-safety, CLI và capability catalog đều success.
- Validate Data run `47783440765`: **success**.
- Deploy to GitHub Pages run `47783440650`: **success**.
- Pages build/deployment run `47783424273`: in progress tại thời điểm ghi nhận.

### Trạng thái Đợt 1 sau Batch 22
- Đợt 1: **đang thực hiện — chưa đủ bằng chứng nghiệm thu toàn bộ repository**.
- Đã bổ sung quyền xóa riêng trí nhớ cục bộ; chưa có kiểm thử trình duyệt thực tế để xác nhận thao tác trên thiết bị thật.
- Còn lại: rà soát sâu các JS/MJS theo từng file; kiểm toán ngữ nghĩa/provenance dữ liệu; kiểm tra tài sản nhị phân; kiểm thử tích hợp trình duyệt và các luồng offline theo kế hoạch Đợt 2.
- Đợt 2 và Đợt 3: chưa bắt đầu.

## Đợt 1 — Batch 23: chặn đường dẫn ngoài ứng dụng trong audit/offline/service worker (2026-12-07)

### Phát hiện
- `audit.js` trước đây tạo URL từ đường dẫn trong static-assets manifest mà chưa chặn URL tuyệt đối, traversal hoặc đường dẫn thoát khỏi base path.
- `offline.js` đọc key từ `data-version.json` rồi đưa thẳng vào cache/download queue.
- `sw.js` kiểm tra response type sau khi fetch; đường dẫn manifest không an toàn có thể tạo request ra ngoài origin trước khi bị loại khỏi cache.

### Sửa chữa
- Thêm `resolveLocalAuditUrl()`; cả `checkFile()` và `fetchJson()` chỉ nhận đường dẫn tương đối nằm trong origin và thư mục ứng dụng.
- Thêm `normalizeLocalAssetPath()` cho offline downloader; manifest có bất kỳ path không an toàn nào sẽ bị từ chối trước khi bắt đầu tải.
- Thêm `resolveLocalAssetUrl()` cho service worker; precache bỏ qua path sai và `DOWNLOAD_BATCH` từ chối path sai trước khi gọi fetch/cache.
- Chặn URL tuyệt đối, traversal `..`, traversal percent-encoded và backslash path.
- Bump `CACHE_VERSION` lên `v1.5.6` và đồng bộ URL đăng ký service worker trong `main.js`.
- Thêm regression tests cho external URL, traversal, encoded traversal và backslash ở audit/offline/service worker.
- Files changed: `js/audit.js`, `js/offline.js`, `sw.js`, `js/main.js`, `tests/audit-diagnostics.test.mjs`, `tests/offline-moc-manifest.test.mjs`, `tests/service-worker-cache.test.mjs`, cùng các test hợp đồng cache version.
- Commits liên quan gồm `193c7e54b0c451b6a90e0262c87f5c255a9e5ae0` và `14c4104c722b64925c24363cb22c9c1258c5b687`.

### Validation trên code commit 14c4104
- Native Runtime run `47784635044`: **success**; syntax/import checks, toàn bộ JavaScript regression tests, Python compile, native path-safety tests, CLI và capability catalog đều success.
- Validate Data run `47784635055`: **success**.
- Deploy to GitHub Pages run `47784635053`: **success**.
- Pages build/deployment event run `47784633902`: pending tại thời điểm ghi nhận.
- Một lượt trước đó trên commit `193c7e5...` thất bại do một test navigation còn kỳ vọng query version cũ `v1.5.5`; đã đồng bộ test sang `v1.5.6` và lượt Native Runtime kế tiếp success.

### Trạng thái Đợt 1 sau Batch 23
- Đợt 1: **đang thực hiện — chưa đủ bằng chứng nghiệm thu toàn bộ repository**.
- Đã harden đường dẫn manifest ở audit/offline/service worker; chưa có browser E2E trên thiết bị thật để xác nhận tải offline, cache update và điều hướng khi mất mạng.
- Còn lại: rà soát sâu các module JS/MJS; semantic/provenance audit dữ liệu; kiểm tra tài sản nhị phân; kiểm thử trình duyệt tích hợp theo kế hoạch.
- Đợt 2 và Đợt 3: chưa bắt đầu.

## Đợt 1 — Batch 24: làm chắc vòng đời native worker (2026-12-07)

- Rà soát lại `runtime/assistant.mjs` tại luồng khởi tạo worker, line protocol, abort, đóng tiến trình và xử lý lỗi.
- Khi worker phát ra protocol line sai JSON, Mộc đánh dấu worker đóng, reject mọi request đang chờ và terminate child process; không tiếp tục dùng worker đã hỏng giao thức.
- Thêm `shutdownTimeoutMs` mặc định 5000 ms, giới hạn cấu hình 1–120000 ms; thao tác `close()` không chờ vô hạn khi worker không thoát.
- Bổ sung test cho malformed protocol, shutdown timeout và kiểm tra giới hạn timeout.
- Files changed: `runtime/assistant.mjs`, `runtime/assistant.test.mjs`.
- Commits: `8cd603904339340a6f10c12155e7dce520c2d273`, `310492c57968c625133b69ccbdc890cfc2bcb877`, `a26bc17794b2e4c063e9fa2d67d6d13fc26bcdb0`.
- Native Runtime run `47784985354` trên commit `a26bc17...`: **success**.

## Đợt 1 — Batch 25: xóa riêng native JSON memory (2026-12-07)

- Bổ sung `createJsonMemoryStore.clear()`; thao tác được nối vào mutation queue, không bị ghi đè bởi các lượt remember đang chờ.
- Lệnh clear ghi lại schema rỗng, vì vậy vẫn khôi phục được file memory có schema cũ/không hợp lệ.
- Thêm CLI flag `node runtime/assistant.mjs --clear-memory`; lệnh dùng `VAN_HIEN_MEMORY_PATH` nếu có, nếu không dùng đường dẫn mặc định, và không khởi động worker/model.
- Thêm test API clear, phục hồi schema lỗi và integration test chạy CLI thật bằng child process.
- Files changed: `runtime/assistant.mjs`, `runtime/assistant.test.mjs`.
- Commits: `c17d997004354644d7bf64217f2d10ea0c44fd92`, `e25c940f079f3b0bb207d41dd8a78340b5082af0`, `402c1dd81c2cb4169d537987a7e8351193727de0`, `8952890cfd0dcca73e76a34b459ad9fda7862c16`.
- Một lượt Native Runtime trên commit `e25c940...` phát hiện lỗi cú pháp do thiếu dấu phẩy giữa hai method; đã sửa ở `402c1dd...`. Lượt cuối trên commit `8952890...` **success**.

### Validation trên code commit 8952890
- Native Runtime run `47785387862`: **success**; toàn bộ bước syntax/import, JS regression, Python compile, native path-safety, CLI và capability catalog đều success.
- Validate Data run `47785387663`: **success**.
- Deploy to GitHub Pages run `47785387739`: **success**.
- Pages build/deployment run `47785385317`: in progress tại thời điểm ghi nhận.

### Phân biệt hai vùng nhớ
- Nút Cài đặt trong trình duyệt chỉ xóa key `vandao_memory_v2` của MemoryEngine.
- Native CLI dùng JSON store riêng tại `~/.van-hien/memory.json` hoặc `VAN_HIEN_MEMORY_PATH`; xóa bằng `--clear-memory`.
- Hai thao tác không xóa vùng nhớ của nhau.

### Trạng thái Đợt 1 sau Batch 25
- Đợt 1: **đang thực hiện — chưa đủ bằng chứng nghiệm thu toàn bộ repository**.
- Các luồng worker/native memory đã được kiểm tra và bổ sung test; vẫn còn rà soát sâu JS/MJS, semantic/provenance dữ liệu và kiểm tra tài sản nhị phân.
- Đợt 2 và Đợt 3: chưa bắt đầu.

## Đợt 1 — Batch 26: sửa an toàn thao tác xóa dữ liệu offline (2026-12-07)

### Phát hiện và sửa chữa
- Đối chiếu js/offline.js với thunghiem/js/platform/offline-manager.js cho thấy production trước đó bắt lỗi IndexedDB ở một khối try/catch con, chỉ ghi cảnh báo rồi vẫn xóa version marker và trả về thành công.
- Chuyển thứ tự thao tác: đếm và xóa IndexedDB trước; chỉ khi thành công mới xóa cache dữ liệu offline và version marker.
- Chỉ xóa các cache người dùng tải về có prefix vandao-core-*; giữ các cache Service Worker vandao-static-*, vandao-html-*, vandao-data-*, vandao-runtime-* để không làm mất app shell và cache vận hành.
- Nếu IndexedDB lỗi, hàm trả false, không xóa cache và không xóa version marker.
- Cập nhật regression test: xác nhận thứ tự IndexedDB → cache → version marker; xác nhận lỗi IndexedDB không làm xóa cache hoặc version marker.
- Files changed: js/offline.js, tests/offline-moc-manifest.test.mjs.
- Commits:
  - 95d135b7e2590bf421c9470db24950e4af61d21d
  - 70001929e928ca1796faef19b0821992fb5f720a

### Validation
- Native Runtime run 47795698736 trên code/test HEAD ac23392...: success; JavaScript syntax/import, toàn bộ regression tests, Python compile, native path-safety, CLI và capability catalog đều success.
- Validate Data run 47795698747: success.
- Deploy to GitHub Pages run 47795698595: success.
- Pages build/deployment event run 47795696795: in progress tại thời điểm ghi nhận.

### Trạng thái sau Batch 26
- Đợt 1: đang thực hiện — chưa đủ bằng chứng nghiệm thu toàn bộ repository.
- Lỗi báo xóa offline thành công dù IndexedDB lỗi đã được sửa và có regression test.
- Đợt 2 và Đợt 3: chưa bắt đầu.

## Đợt 1 — Batch 27: bổ sung kiểm thử trình duyệt theo API production (2026-12-07)

### Đối chiếu với repo thử nghiệm
- Đã dùng thunghiem làm nguồn tham khảo cho browser smoke test và luồng kiểm tra offline.
- Không sao chép nguyên bài test: test thử nghiệm giả định MocAI.getSystemStatus() và cache v1.6.5, trong khi production công bố MocAI.validate() và Service Worker cache v1.5.6.
- Bài test production được viết theo API thực tế và kiểm tra khởi động dữ liệu, 11 capability, điều hướng danh mục, tìm kiếm giao diện, hỏi đáp, memory follow-up, RAG source-verification, cache Service Worker và tải lại khi offline.

### Files và commits
- Thêm .github/workflows/browser-e2e.yml và tests/browser-smoke.mjs.
- Commits:
  - e0a5eb36b00c7452e76badc7b7d2f5cf6076dda8
  - 1291894e0a73c2e83ca3302f627a7fd39b76a6cf
  - 0e1984756d305c63aac0ae4625c8aafd70b120ab
  - b37a057d189ce6958a21d0be122cad5814c868d7
  - bbf120637ab56291caff0b28f02389c07768e2e2
  - 3a0a7f74bb308fd5443be2973e037e9480690f99
  - ac23392d5f296e11d8fe09a069c8fff2d5ab23e8

### Validation và lỗi test đã xử lý
- Các lượt Browser E2E trước đó thất bại do bài test chưa bám đúng hợp đồng production: file test chưa có ở commit tạo workflow; readiness probe bất đồng bộ; chờ lưới Văn Hiến trước khi điều hướng; kiểm tra sai điều kiện vào RAG; và kỳ vọng sai source label (production trả moc-native-grounded).
- Các giả định trên đã được điều chỉnh trong các commit kế tiếp; không dùng các lượt thất bại đó làm bằng chứng ứng dụng đã đạt hoặc không đạt.
- Browser E2E run 47795698727 trên commit ac23392...: in progress tại thời điểm ghi checkpoint. Chưa công nhận browser smoke đạt cho đến khi job hoàn tất success.
- Native Runtime, Validate Data và Deploy trên cùng code/test HEAD đều success như ghi ở Batch 26.

### Trạng thái sau Batch 27
- Đợt 1: đang thực hiện — browser E2E chưa nghiệm thu; chưa đủ bằng chứng hoàn tất toàn bộ repository.
- Browser test hiện bao phủ một đường đi chính; chưa thay thế kiểm thử chéo nhiều trình duyệt, kích thước màn hình, tình huống dữ liệu lỗi, hủy truy vấn, cập nhật cache và thiết bị thật.
- Còn lại: hoàn tất rà soát module/data/assets chưa có bằng chứng; xử lý các lỗi thực tế do browser E2E phát hiện nếu có; xác nhận toàn bộ CI trên commit mã cuối cùng; cập nhật checkpoint nghiệm thu.
- Đợt 2 và Đợt 3: chưa bắt đầu.



## Đợt 1 — Batch 28: đồng bộ hợp đồng phiên bản cache trong regression tests (2026-12-07)

### Phát hiện
- js/main.js đăng ký Service Worker bằng query version v1.5.7 và sw.js khai báo CACHE_VERSION = v1.5.7.
- Năm regression tests vẫn giữ một phần kỳ vọng v1.5.6; điều này tạo ra 5 lỗi kiểm thử dù mã nguồn production đã được nâng lên v1.5.7.
- Một số test đã được đồng bộ một phần nhưng vẫn còn query-version assertion cũ; CI tiếp tục phát hiện 3 lỗi còn lại. Không sửa mã production chỉ để thỏa kỳ vọng cache cũ.

### Sửa chữa
- Đồng bộ cả CACHE_VERSION và URL đăng ký Service Worker trong:
  - tests/fate-work-title-ui.test.mjs
  - tests/fortune-reflection-ui.test.mjs
  - tests/navigation-ui.test.mjs
  - tests/pagination-config.test.mjs
  - tests/record-metadata-ui.test.mjs
- Không thay đổi API, ID, cấu trúc dữ liệu hoặc mã runtime production.
- Commits liên quan: 0f20140e, 85abb5af, 4024d8b1, ab1bf056, c7ace326, 1a237cbe, 101877a9, e4bfa26f.

### Validation trên commit e4bfa26f9045d3f8a42aadb2559ad5b274e8db72
- Native Runtime run 47798382477: success.
  - 87 file JavaScript/MJS được kiểm tra cú pháp.
  - 268 relative imports được kiểm tra.
  - Regression tests: 182/182 passed, 0 failed.
  - Các bước Python compile, native path-safety, CLI và capability catalog hoàn tất trong workflow thành công.
- Validate Data run 47798382330: success.
- Deploy to GitHub Pages run 47798382474: success.
- Pages build/deployment run 47798380701: success.

### Trạng thái sau Batch 28
- Nhóm regression tests liên quan đến cache version đã đạt trên commit nêu trên.
- Browser E2E vẫn chưa được nghiệm thu; lần chạy trước 47795698727 thất bại ở bước offline reload khi không tìm thấy #view-home. Cần tiếp tục chẩn đoán và chạy lại trên commit mới.
- Đợt 1 vẫn đang thực hiện; chưa xác nhận hoàn tất toàn bộ mã nguồn, dữ liệu, tài nguyên và trải nghiệm trình duyệt.
- Đợt 2 và Đợt 3: chưa bắt đầu.


## Đợt 1 — Batch 29: chẩn đoán và chạy lại Browser E2E trên production (2026-12-07)

### Thay đổi bài kiểm thử
- Giữ nguyên tiêu chí yêu cầu app shell hiển thị sau offline reload.
- Bổ sung diagnostics khi offline reload không khôi phục được app shell: URL, sự hiện diện và display của #view-home, nội dung body, controller script URL và danh sách cache. Không hạ tiêu chí kiểm thử xuống chỉ còn DOM attached.
- Không thay đổi Service Worker hoặc mã production trong batch này; lần lỗi trước không tái hiện ở lượt chạy mới, vì vậy chưa kết luận được nguyên nhân gốc của timeout cũ.

### Browser E2E trên commit 486e2f28344b095fb643b8280b7dfb3897c971dd
- Browser E2E run 47798605552: success.
- Browser smoke output: status passed; Mộc validation ok; 11 capabilities; 11 agents tương thích; 94 works, 82 authors, 218 indexed records.
- UI catalogue: 5 cards trên trang đầu.
- Memory flow: nguồn local-data; follow-up được trả lời; lịch sử 2 lượt.
- RAG flow: source moc-native-grounded; các giai đoạn retrieval, reasoning, validation đều được ghi nhận.
- Service Worker cache version được kiểm tra: v1.5.7; offline reload và nạp Mộc từ cache thành công.
- Native Runtime run 47798605536: success.
- Validate Data run 47798605503: success.
- Deploy to GitHub Pages run 47798605498: success.

### Trạng thái sau Batch 29
- Đường đi Browser E2E chính từ khởi động, danh mục, tìm kiếm, phân tích, Bói Thơ, Memory nhiều lượt, RAG và offline đã có một lượt Chromium thành công trên commit hiện hành.
- Chưa xem đây là kiểm thử chéo nhiều trình duyệt/thiết bị; responsive viewport, malformed data, cancellation trong trình duyệt và cache-update lifecycle vẫn cần kiểm tra bổ sung.
- Đợt 1 vẫn đang thực hiện; semantic/provenance audit dữ liệu, kiểm tra tài sản nhị phân và các file chưa có bằng chứng review vẫn còn.
- Đợt 2 và Đợt 3: chưa bắt đầu.


## Đợt 1 — Batch 30: sửa trạng thái trợ năng của menu mobile (2026-12-07)

### Phát hiện và sửa chữa
- Browser viewport audit phát hiện switchView() đóng class show của navMenu nhưng không đồng bộ aria-expanded của nút mobile-menu-btn; trạng thái trợ năng có thể báo menu vẫn mở sau khi menu đã đóng.
- router.js hiện đặt aria-expanded=false cùng lúc đóng menu khi chuyển view.
- Bổ sung regression contract trong tests/navigation-ui.test.mjs.
- Bổ sung Browser E2E viewport 390x844: mở menu, xác nhận aria-expanded=true, chọn Trang Chủ, xác nhận menu đóng và aria-expanded=false; sau đó khôi phục viewport desktop.
- Commits: d299b992 (production fix), 0a0f4063 (unit contract), 65983a05 (browser E2E).

### Validation trên commit 65983a05554933714e0f0e590b4d98509e65fdb8
- Native Runtime run 47798956617: success; 87 JS/MJS syntax checks; 268 relative imports; regression tests 183/183 passed, 0 failed; Python compile, native path-safety, CLI và capability catalog đều success.
- Browser E2E run 47798956672: success, gồm mobile navigation accessibility flow.
- Validate Data run 47798956727: success.
- GitHub Pages build run 47798954963: success.
- Deploy to GitHub Pages run 47798963271: success.

### Trạng thái sau Batch 30
- Menu mobile và trạng thái ARIA đã được kiểm tra bằng regression test và Chromium Browser E2E ở viewport hẹp.
- Đây vẫn là kiểm thử viewport mô phỏng, không thay thế kiểm tra trên thiết bị thật hoặc nhiều trình duyệt.
- Đợt 1 vẫn đang thực hiện; kiểm toán semantic/provenance dữ liệu, kiểm tra các tài nguyên nhị phân còn lại và các hạng mục review chưa có bằng chứng vẫn phải hoàn tất.
- Đợt 2 và Đợt 3: chưa bắt đầu.


## Đợt 1 — Batch 31: kiểm tra tài nguyên tĩnh và sửa metadata PWA sai (2026-12-07)

### Kiểm tra tài nguyên
- Đối chiếu assets/ với static-assets.json; các đường dẫn PWA icon được khai báo trong manifest.json đều tồn tại.
- Kiểm tra hình ảnh chính: khung.jpg là 720x1200; nen.jpg là 1080x1822; apple-touch-icon.png là 180x180; web-app-manifest icons là 192x192 và 512x512.
- Kiểm tra trực quan khung.jpg, nen.jpg, loading-spinner.webp, apple-touch-icon và các PWA PNG: không phát hiện file hỏng; biểu tượng chính dùng hình lá ngọc.
- favicon.svg được xác nhận là SVG biểu tượng lá ngọc; font AlexBrush-Regular.woff2 có signature WOFF2 hợp lệ.
- assets/models/README.md xác nhận production dùng Native JavaScript Mộc Core và không chứa trọng số GGUF hoặc bộ tải mô hình.
- favicon-16x16.png và favicon-32x32.png là hình spinner; index.html không liên kết trực tiếp hai file này, mà dùng favicon.svg và PWA icon 192x192. favicon.ico có các biến thể 48/32/16 px; chưa giải mã pixel để xác nhận hình bên trong.

### Phát hiện và sửa chữa
- manifest.json từng khai báo ảnh artwork khung.jpg và nen.jpg như ảnh chụp màn hình ứng dụng, đồng thời khai sai kích thước và gán khung.jpg thành form_factor wide dù file thực tế là ảnh dọc.
- Gỡ thuộc tính screenshots khỏi PWA manifest cho đến khi có ảnh chụp giao diện ứng dụng thực sự; giữ nguyên các artwork đang được dùng trong giao diện.
- Thêm regression test bảo đảm mọi icon được khai báo trong manifest và shortcuts đều trỏ tới file tồn tại: tests/release-version-contract.test.mjs.
- Commits: 83f4d550 (sửa manifest), 16cb5d9c (icon asset contract test).

### Validation trên commit 16cb5d9c6499840d70fefd283fbb7024c68fd278
- Native Runtime run 47799450384: success; 87 JS/MJS syntax checks; 268 relative imports; regression tests 184/184 passed, 0 failed; Python compile, native path-safety, CLI và capability catalog success.
- Validate Data run 47799450263: success; 176 file JSON trong data/tac-pham và data/tac-gia được kiểm tra cấu trúc; 0 errors, 0 warnings.
- Data integrity: 94 works, 82 authors, 24 genres, 18 theory volumes; 0 errors, 0 warnings.
- System map: 217 files, 235 records, 890 edges; build current.
- Deploy to GitHub Pages run 47799450465: success.

### Trạng thái sau Batch 31
- PWA manifest không còn khai báo artwork như screenshot ứng dụng; các icon PWA được kiểm tra tồn tại và version 1.3.2 nhất quán giữa VERSION, HTML và manifest.
- Các kiểm tra dữ liệu trên chỉ xác nhận cấu trúc, metadata completeness và integrity; không chứng minh từng phát biểu văn học/lịch sử có nguồn độc lập. Semantic/provenance audit vẫn còn.
- Chưa giải mã trực quan favicon.ico; tài sản nhị phân khác và font cần tiếp tục đối chiếu theo yêu cầu thực tế.
- Đợt 1 vẫn đang thực hiện; Đợt 2 và Đợt 3 chưa bắt đầu.


## Đợt 1 — Batch 32: rà soát và đánh dấu metadata của bản ghi chưa xác minh (2026-12-07)

### Phát hiện
- Bản ghi tuoi-tho-tho được đánh dấu authorshipStatus=unverified và sourceReferences rỗng có chủ đích, nhưng detail JSON vẫn chứa loai_hinh khác index, các tags không khớp với cảnh báo trong index và cam_xuc không có căn cứ nội dung.
- Bản ghi này đã có mô tả nói rõ chưa đủ tư liệu thư mục; không được tự bổ sung nguồn hoặc coi tên gọi/tác giả/niên đại là dữ kiện đã xác nhận.

### Sửa chữa
- Đồng bộ loai_hinh và tags của detail với thông tin cảnh báo trong index; bỏ cam_xuc không có căn cứ.
- Thêm verificationStatus=needs-source và verificationNote cho cả index/detail; giữ authorshipStatus=unverified và sourceReferences=[] để không tạo nguồn giả.
- Bổ sung nội dung giải thích rằng thể loại, mốc thời gian và nhãn tìm kiếm chỉ là metadata tạm thời.
- Mở rộng validator để thử so sánh toàn bộ facet index/detail đã tạo quá nhiều lỗi giả vì tags/the_loai/era/style có thể được chi tiết hóa riêng ở hồ sơ detail. Đã thu hẹp lại validator về các trường được hợp đồng hiện tại quy định phải đồng nhất; không ép hai lớp dữ liệu bằng nhau ở các facet không có quy định.
- Auto Update Manifests ban đầu gặp conflict khi hai lần cập nhật cùng chạm data-version.json; sau lần cập nhật dữ liệu tiếp theo, workflow đã sinh lại manifest và system map thành công.
- Commits liên quan: e6bf0d47, 2e702a3c, be75e9df, 90ac1913, b64f4bd8, 71cac9ff.

### Validation trên code/data commit b64f4bd8 và manifest commit 71cac9ff
- Native Runtime run 47800202493 trên code/data commit: success.
- Browser E2E run 47800202369 trên code/data commit: success.
- Validate Data run 47800258127 trên manifest commit: success.
  - Detail structure audit: 176 file, 0 errors, 0 warnings.
  - Metadata completeness: 94 works và 82 authors; sourceReferences không thiếu ở các bản ghi cần nguồn; 1 bản ghi tuoi-tho-tho được chủ ý để trống vì chưa xác minh.
  - Content completeness: 0 missing/short, 0 placeholder ở data/tac-pham và data/tac-gia.
  - Integrity: 94 works, 82 authors, 24 genres, 18 theory volumes; 0 errors, 0 warnings.
  - System map: 217 files, 235 records, 890 edges; current.
- Deploy to GitHub Pages run 47800258182: success.

### Trạng thái sau Batch 32
- Cấu trúc, completeness và integrity của dữ liệu đạt CI; điều này không thay thế việc đọc và xác minh từng nguồn tham khảo.
- Bản ghi tuoi-tho-tho được giữ lại ở trạng thái needs-source/unverified, không được coi là một tác phẩm hoặc quy thuộc đã xác minh.
- Semantic/provenance audit của toàn bộ nội dung và URL nguồn vẫn chưa hoàn tất; Đợt 1 chưa được nghiệm thu.
- Đợt 2 và Đợt 3: chưa bắt đầu.


## Đợt 1 — Batch 33: kiểm tra trạng thái provenance và đường hiển thị cảnh báo (2026-12-07)

### Kiểm kê trạng thái dữ liệu hiện hành
- Works: 94 bản ghi; 93 có sourceReferences; tuoi-tho-tho là bản ghi duy nhất chủ ý để trống và được gắn needs-source/unverified.
- Authors: 82/82 có sourceReferences.
- Genre dictionary: 24 mục; 20 needs-source và 4 source-listed-unreviewed. Các mục có trạng thái chờ rà soát đều mang verificationNote.
- Danh ngôn: 75 mục; 70 needs-source, 4 original-in-repository, 1 translated-paraphrase. main.js chỉ đưa verified và original-in-repository vào tập trích dẫn hiển thị; các mục needs-source và translated-paraphrase không được dùng làm quote ngẫu nhiên.

### Kiểm tra đường hiển thị cảnh báo
- KnowledgeAgent chuyển genre.verificationNote vào trường detail.
- OutputAI.render hiển thị result.detail trong ask-detail-box / Tiểu dẫn, nên cảnh báo nguồn không bị bỏ khỏi thẻ trả lời.
- Thêm regression test vào tests/record-metadata-ui.test.mjs để bảo đảm các genre needs-source/source-listed-unreviewed có verificationNote và ghi chú được chuyển tới UI.

### Validation
- Native Runtime run 47800579305 trên commit 9abf17a4: success; 87 JS/MJS syntax checks; 268 relative imports; regression tests 185/185 passed, 0 failed; Python compile, native path-safety, CLI và capability catalog success.
- Validate Data run 47800371759 trên commit a2568798: success; detail structure, metadata/content completeness, integrity và system map đều success.
- Deploy to GitHub Pages run 47800371812 trên commit a2568798: success.

### Trạng thái sau Batch 33
- Cảnh báo provenance đã được kiểm tra trên các đường hiển thị AI và quote ngẫu nhiên; dữ liệu chờ nguồn không được coi là trích dẫn đã xác minh.
- Việc có URL trong sourceReferences chưa chứng minh nguồn đó thực sự hỗ trợ mọi mệnh đề. Chưa mở và đối chiếu độc lập toàn bộ URL nguồn của tác giả, tác phẩm và từ điển thể loại.
- Semantic/provenance audit toàn bộ nội dung vẫn chưa hoàn tất; Đợt 1 chưa được nghiệm thu.
- Đợt 2 và Đợt 3: chưa bắt đầu.

## Đợt 1 — Batch 34: đối chiếu ranh giới điều phối Mộc với repo thử nghiệm (2026-12-07)

### Kết quả đối chiếu
- Production có 11 capability adapters trong js/ai/capabilities/index.js; MocCapabilityRegistry quản lý method map, delegation metadata và validate method tồn tại.
- js/ai/moc-master.js của production là bộ điều phối chính: dispatchRegisteredAgentIntent tra cứu task qua MocCapabilityRegistry rồi gọi handler tương ứng; các luồng phân tích/RAG hiện hữu tiếp tục dùng API nội bộ đã có.
- Repo thunghiem có js/runtime/moc-capability-engine.js với buildMocCapabilityPlan(), integrateMocCapabilities(), getMocCapabilityCatalog() và validateMocCapabilityCatalog(). Tuy nhiên js/ai/moc-master.js trong thunghiem chỉ import catalog/validator; integrateMocCapabilities không được gọi trong file master (0 occurrence).
- Vì vậy engine này là tiện ích lập kế hoạch/thử nghiệm và kiểm tra catalog, không phải luồng điều phối production đang được repo thử nghiệm sử dụng. Không sao chép engine vào production vì sẽ tạo thêm một lớp lập lịch/điều phối trùng với dispatch hiện có và có nguy cơ gọi lặp Agent.
- Giữ lại những phần tham khảo đã có giá trị và đã kiểm thử: Browser E2E theo API production, offline path safety/lifecycle, và các contract kiểm tra capability registry. Không thay đổi API public trong batch này.

### Bằng chứng
- Browser E2E run 47798956672 và 47800202369: 11 capabilities, 11 agents, RAG/Memory/offline flows success.
- Native Runtime run 47800579305: 185/185 regression tests passed, bao gồm capability catalog validation.
- Các nguồn đối chiếu: thunghiem/js/runtime/moc-capability-engine.js, thunghiem/js/ai/moc-master.js, thunghiem/tests/moc-capability-integration.test.mjs; production js/ai/capabilities/index.js và js/ai/moc-master.js.

### Trạng thái sau Batch 34
- Chưa có bằng chứng rằng cần tích hợp thêm capability engine để đáp ứng hợp đồng production hiện tại; không thêm module trùng chức năng.
- Phần còn thiếu của Đợt 1 tập trung vào kiểm toán provenance thực chất của nguồn, các tài nguyên chưa kiểm tra pixel-level và các file chưa có bằng chứng review.
- Đợt 1 chưa nghiệm thu; Đợt 2 và Đợt 3 chưa bắt đầu.

## Đợt 1 — Batch 35: kiểm chứng trích dẫn nội bộ và ổn định manifest workflow (2026-12-07)

### Phát hiện và sửa chữa
- 4 danh ngôn mang verificationStatus=original-in-repository đều khai báo nguồn Tuyên ngôn Văn Đạo - Quyển 0. Đã đối chiếu trực tiếp: cả 4 câu xuất hiện nguyên văn trong data/data-ly-thuyet.json, bản ghi quyen-0, contentType=project-authored-methodology.
- Thêm regression test kiểm tra số lượng allowlist nội bộ, tác giả/nguồn, loại tài liệu và exact-text match. Test sẽ thất bại nếu câu được gắn original-in-repository nhưng không còn trùng nội dung tài liệu nguồn.
- Sửa auto-update-manifests workflow ở commit 1e833b1: khi có cập nhật đồng thời, job fetch/reset về main mới nhất, tái sinh manifest/system-map, validate trước khi commit và thử push có giới hạn; không rebase manifest được sinh từ snapshot cũ.
- Kiểm tra định dạng sourceReferences của 200 bản ghi tác phẩm/tác giả/thể loại: 332 URL? Không; sau khi kiểm tra bằng regex URL http/https đúng cú pháp, có 332 tham chiếu hợp lệ về mặt cú pháp, không phát hiện URL sai định dạng. Kiểm tra này không xác minh HTTP status hoặc nội dung nguồn.

### Validation trên commit 0e790d30
- Native Runtime run 47801538249: success; 87 JS/MJS files syntax-checked; 268 relative imports checked; 30 test files discovered; 186/186 tests passed, 0 failed; Python compile, native path-safety, CLI và capability catalog success.
- Validate Data run 47801538388: success; detail structure, metadata completeness, content completeness, data integrity và generated system map đều success.
- Deploy to GitHub Pages run 47801538599: success.

### Trạng thái sau Batch 35
- Trích dẫn nội bộ được kiểm tra bằng đối chiếu nguyên văn với tài liệu nguồn trong repository; điều này chỉ xác minh provenance nội bộ, không phải xác minh nguồn học thuật bên ngoài.
- 332 sourceReferences của tác phẩm/tác giả/thể loại chỉ mới được kiểm tra cú pháp URL; chưa kiểm tra URL còn truy cập được hay nguồn có hỗ trợ từng phát biểu hay không.
- Danh ngôn needs-source vẫn được ẩn khỏi trích dẫn ngẫu nhiên; không tự bổ sung nguồn ngoài.
- Đợt 1 chưa nghiệm thu vì semantic/provenance audit bên ngoài và rà soát nội dung toàn kho chưa hoàn tất. Đợt 2 và Đợt 3 chưa bắt đầu.

## Đợt 1 — Batch 36: bổ sung kiểm tra cú pháp Service Worker gốc (2026-12-07)

### Phát hiện và sửa chữa
- Workflow validate-runtime.yml quét cú pháp JavaScript trong js/, tests/ và runtime/ nhưng bỏ sót sw.js ở thư mục gốc, dù file này chứa toàn bộ logic Service Worker.
- Bổ sung node --check sw.js vào cùng bước kiểm tra cú pháp; giữ nguyên cấu trúc test và các API hiện có.

### Validation trên commit 1587b43e
- Validate Văn Hiến native runtime run 47801697920: success; 87 JS/MJS files syntax-checked; 268 relative imports checked; 30 test files discovered; 186/186 tests passed, 0 failed; Python compile, native path-safety, CLI và capability catalog success.
- Validate Data run 47801697977: success; detail structure, metadata completeness, content completeness, data integrity và system map đều success.

### Trạng thái sau Batch 36
- Root Service Worker đã được đưa vào syntax gate của CI; không thay đổi runtime behavior.
- Đợt 1 vẫn chưa nghiệm thu: còn rà soát semantic/provenance nguồn ngoài, các module và tài nguyên chưa có bằng chứng kiểm tra trực tiếp. Đợt 2 và Đợt 3 chưa bắt đầu.

## Đợt 1 — Batch 37: sửa sai lệch tài liệu kiến trúc về OutputAI (2026-12-07)

### Phát hiện và sửa chữa
- docs/OPERATIONAL_ARCHITECTURE.md trước đây ghi DialogueEngine và InsightValidator chưa được gọi trong luồng production. Kiểm tra trực tiếp js/ai/output-ai.js cho thấy nhận định đó sai: OutputAI.validateAnswerForDisplay() gọi filterStyledOutput() rồi InsightValidator.validate(); OutputAI.render() gọi DialogueEngine.processConversation() và có fallback khi lỗi.
- Sửa tài liệu để phân biệt đúng ranh giới: Mộc là dispatcher duy nhất; InsightValidator và DialogueEngine được gọi ở presentation boundary của OutputAI, không phải dispatcher/RAG riêng.
- Ghi rõ kiểm định fail-closed: nếu validation fail hoặc throw, OutputAI trả thông báo từ chối cố định; evidence check chỉ bật khi result.evidenceText có văn bản nguồn.
- Commits: e953f112 (architecture documentation).

### Trạng thái sau Batch 37
- Tài liệu kiến trúc đã khớp với đường gọi thực tế của OutputAI theo mã nguồn hiện tại.
- Đây là sửa lỗi tài liệu; không thay đổi runtime code hay API.
- Đợt 1 chưa nghiệm thu; vẫn còn semantic/provenance audit nguồn ngoài và các nhóm file/tài nguyên chưa có bằng chứng rà soát đầy đủ.

## Đợt 2 — Batch 1: kiểm thử giao diện hỏi đáp xuyên luồng Mộc/RAG (2026-12-07)

### Phạm vi đối chiếu

- Repository đích: `thandanh83-sys/van_hien`, nhánh `main`.
- Repository tham khảo: `thandanh83-sys/thunghiem`, nhánh `main`.
- Snapshot tham khảo tại thời điểm kiểm tra: `thunghiem` HEAD `7761a78463ddf1715591adbca308cecf71c92852`.
- Snapshot đích trước khi bắt đầu batch: `van_hien` HEAD `228d0a1431b06a4456695ff21c32275e39cdaf7f`.
- Cả hai Git tree được đọc đệ quy và trả về `truncated=false`: production 393 entries; thử nghiệm 387 entries.
- Đối chiếu `.github/workflows/browser-e2e.yml`, `tests/browser-smoke.mjs`, các test RAG/Memory và offline. Repo thử nghiệm cung cấp thêm ví dụ cho phân tích văn bản, Bói Thơ, settings/offline lifecycle; chỉ dùng làm tiêu chí tham khảo, không sao chép module hoặc API khác kiến trúc production.

### Thay đổi kiểm thử

- Mở rộng `tests/browser-smoke.mjs` để đi qua controller giao diện công khai bằng ô `#search-input`, thay vì chỉ gọi trực tiếp `MocAI.dispatch()`.
- Kiểm tra luồng hỏi xác minh nguồn được chuyển vào RAG, thẻ trả lời được render trong `#heritage-grid`, thanh lọc danh mục được ẩn ở chế độ hỏi đáp, và câu hỏi tiếp nối “Tác phẩm này thuộc thể loại nào?” nhận được câu trả lời.
- Không thay đổi mã production, API public, ID dữ liệu hoặc cấu trúc dữ liệu trong batch này.

### Diễn biến kiểm thử và hiệu chỉnh

- Commit thử đầu tiên `94583cda9bec4e7380aa3df6775b6e215242b208` dùng câu “Ai viết Truyện Kiều?” nhưng kỳ vọng UI render thẻ hỏi đáp. Browser E2E run `47807629920` thất bại tại assertion đó. Phân tích đường đi `MocAI.processQuery()` cho thấy kết quả có nguồn `agent-guided-search` được giữ theo hợp đồng tìm kiếm danh mục cũ; vì vậy giả định của test không đúng với contract UI, chưa đủ căn cứ kết luận lỗi production.
- Điều chỉnh smoke test sang câu xác minh nguồn, vốn chọn rõ tuyến RAG; commit cuối batch `59ec79052bc00cf29fe9ae0dc43d740a5ee0d453`.

### Kết quả trên commit `59ec79052bc00cf29fe9ae0dc43d740a5ee0d453`

- Browser E2E run `47807872932`: **success**. Chromium smoke output xác nhận:
  - Mộc validation `ok`, 11 capabilities, 11 agents tương thích.
  - Dữ liệu bootstrap: 94 works, 82 authors, 218 indexed records.
  - Trang danh mục hiển thị 5 thẻ ở trang đầu.
  - Memory flow: nguồn `local-data`, câu hỏi tiếp nối có câu trả lời, lịch sử 2 lượt.
  - RAG flow: nguồn `moc-native-grounded`; các giai đoạn `retrieval`, `reasoning`, `validation` đều được ghi nhận.
  - Service Worker cache version `v1.5.7`; offline reload và tải Mộc từ cache thành công.
  - Các assertion bổ sung về Q&A giao diện và câu hỏi tiếp nối đã qua.
- Native Runtime run `47807872553`: **success**; 87 tệp JS/MJS syntax-checked, 268 relative imports, 30 test files; toàn bộ bước kiểm tra runtime, Python compile, native path-safety, CLI và capability catalog thành công.
- Validate Data run `47807872923`: **success**; 94 works, 82 authors, 24 genres, 18 theory volumes; 0 errors, 0 warnings; generated system map current.
- Deploy to GitHub Pages run `47807872679`: **success**.
- Pages build and deployment run `47807871118`: **success**.

### Kết luận Batch 1

- Đã có bằng chứng Chromium E2E cho luồng tìm kiếm danh mục, Q&A giao diện, RAG, Memory nhiều lượt, Mộc registry, phân trang 5 mục, menu mobile, Service Worker cache và offline reload trên commit ghi nhận.
- Đây là một smoke flow tích hợp trên Chromium, chưa thay thế kiểm thử ma trận nhiều trình duyệt/thiết bị, nhiều ca dữ liệu biên, race/cancellation hoặc kiểm thử tải.
- Không có module từ repo thử nghiệm được sao chép vào production trong batch này; không phát hiện nhu cầu thêm một bộ điều phối thứ hai.
- Đợt 2 **đang tiếp tục**, chưa nghiệm thu. Đợt 3 chưa bắt đầu. Đợt 1 vẫn chưa được nghiệm thu riêng; các tồn đọng của Đợt 1 không được xem là đã xử lý nhờ các workflow trên.


## Đợt 2 — Batch 2: kiểm thử luồng Thi Pháp, Bài thơ hôm nay và sửa menu mobile cùng trang (2026-12-07)

### Đối chiếu repo thử nghiệm

- Tiếp tục dùng `thandanh83-sys/thunghiem` làm nguồn tham khảo test flow; smoke test của repo thử nghiệm có kiểm tra Thi Pháp, Bói Thơ/Bài thơ hôm nay và trạng thái các thao tác offline.
- Đối chiếu markup và handler production trước khi bổ sung test: `index.html` có `#nav-analyze`, `#analyze-input`, `#btn-analyze`, `#analyze-result`, `#btn-daily-poem`, `#fate-modal-overlay`; `js/main.js` nối các điều khiển này với `executePipeline()` và `randomPoem()`.
- Không sao chép implementation từ repo thử nghiệm; chỉ mở rộng smoke test production theo DOM/API thực tế của `van_hien`.

### Luồng kiểm thử được bổ sung

- Thi Pháp: chuyển view, nhập hai câu thơ nhiều dòng, chạy phân tích, kiểm tra các bước kết quả và nội dung Khúc Tán Thưởng/Gợi Mở.
- Bài thơ hôm nay: mở modal, chờ tác phẩm và phần bình luận hoàn tất, kiểm tra các phần nội dung, đóng modal và chờ modal thực sự ẩn trước khi tiếp tục.
- Duy trì các luồng Browser E2E trước đó: tìm kiếm, hỏi đáp giao diện, RAG, Memory nhiều lượt, danh mục 5 thẻ, Mộc registry, menu mobile, Service Worker và offline reload.

### Lỗi tích hợp phát hiện và sửa

- Browser E2E run `47808261843` trên commit `4e6f8ff8c684482a4da0dd19ae9f8f4b55060c51` đã chạy qua các assertion Thi Pháp và Bài thơ hôm nay, nhưng thất bại ở kiểm tra menu mobile: khi người dùng chọn lại view đang mở (Trang Chủ), `aria-expanded` vẫn là `true`.
- Truy nguyên `js/router.js`: `switchView()` trả về sớm khi `currentViewId === viewId`, trước đoạn đóng menu mobile. Vì vậy trường hợp điều hướng đến chính trang hiện tại không đồng bộ trạng thái menu và ARIA.
- Sửa `js/router.js`: đóng menu và đặt `aria-expanded=false` trước nhánh trả về sớm; loại bỏ đoạn đóng menu bị trùng ở phía dưới.
- Bổ sung test hành vi trong `tests/navigation-ui.test.mjs`: giả lập DOM ở trạng thái menu mở, chọn lại view đang hoạt động và xác nhận class menu được gỡ cùng ARIA reset.
- Điều chỉnh smoke test để đợi modal Bài thơ hôm nay đóng hoàn toàn trước khi bắt đầu kiểm tra menu; dùng fixture thơ nhiều dòng thật.
- Commits: `9989503a3255232ed0eed8e7dc5bafeb32d78f2d` (production fix), `4e938c2e340c1bf467c9a2b92c6de8e5b39f5187` (unit regression), `ff54a95f5454cdf091344ae5a84eaf6595ffd271` (browser test fixture).

### Validation trên code checkpoint `ff54a95f5454cdf091344ae5a84eaf6595ffd271`

- Browser E2E run `47808817085`: **success**; toàn bộ smoke test Chromium đã qua, gồm Thi Pháp, Bài thơ hôm nay, menu mobile sau khi đóng modal, Q&A/RAG/Memory và offline.
  - Runtime Mộc: 11 capabilities, 11 agents, 94 works, 82 authors, 218 indexed records.
  - Danh mục: 5 thẻ ở trang đầu.
  - Memory: follow-up có câu trả lời; lịch sử 2 lượt.
  - RAG: `moc-native-grounded`; các stage retrieval/reasoning/validation được ghi nhận.
  - Service Worker cache: `v1.5.7`; offline reload và Mộc facade từ cache thành công.
- Native Runtime run `47808817082`: **success**.
- Validate Data run `47808817121`: **success**.
- Deploy to GitHub Pages run `47808817065`: **success**.
- Pages build and deployment run `47808815258`: **success**.

### Kết luận Batch 2

- Đã phát hiện và sửa lỗi thực tế của router khi người dùng chọn lại trang đang mở trên mobile; có cả regression test hành vi và Browser E2E xác nhận.
- Các luồng Thi Pháp và Bài thơ hôm nay đã được kiểm tra bằng Chromium, không chỉ bằng đọc mã hoặc test đơn vị.
- Phạm vi browser hiện vẫn là Chromium/headless trên viewport desktop/mobile mô phỏng; chưa phải kiểm thử thiết bị vật lý hoặc ma trận nhiều trình duyệt.
- Đợt 2 tiếp tục; chưa nghiệm thu. Đợt 3 chưa bắt đầu.


## Đợt 2 — Batch 3: kiểm thử hủy tải offline và giao diện Cài đặt (2026-12-07)

### Phạm vi kiểm tra

- Đối chiếu luồng offline production trong `js/offline.js`, phần điều khiển Cài đặt trong `js/main.js`, markup `index.html`, cùng các test `tests/offline-moc-manifest.test.mjs` và `tests/service-worker-cache.test.mjs`.
- So sánh với `thunghiem/tests/offline-lifecycle.test.mjs` để chọn các contract có thể áp dụng trực tiếp mà không sao chép implementation thử nghiệm.

### Thay đổi kiểm thử

- Mở rộng `tests/offline-moc-manifest.test.mjs` với test hủy tải giữa hai batch:
  - Tạo manifest giả có 8 tệp.
  - Hủy sau khi batch đầu hoàn tất 5 tệp.
  - Xác nhận trạng thái `cancelled`, số tệp hoàn tất/lỗi, không tải batch tiếp theo.
  - Xác nhận không ghi dấu phiên bản hoàn tất và trạng thái `isDownloadingNow()` được reset.
- Mở rộng `tests/browser-smoke.mjs` để mở/đóng dialog Cài đặt thật trên Chromium và xác nhận các điều khiển Tải Toàn Bộ, Hủy tải, Xóa Dữ Liệu Offline và Xóa Trí Nhớ Hội Thoại hiện diện.
- Không thay đổi mã production hoặc hợp đồng API trong batch này.

### Commits

- `78a4dbe4a411cd252ef9862062696f1b96ac70b0` — thêm test hủy tải offline.
- `35157c49a0c07330474ed0c4f699f4d0bf6f6d25` — bổ sung kiểm thử dialog Cài đặt trên trình duyệt.

### Validation trên code checkpoint `35157c49a0c07330474ed0c4f699f4d0bf6f6d25`

- Browser E2E run `47809241954`: **success**; Chromium smoke flow hoàn tất.
- Native Runtime run `47809241891`: **success**; 87 tệp JS/MJS syntax-checked, 268 relative imports, 30 test files; **188/188 tests passed, 0 failed**; Python compile, native path-safety, CLI và capability catalog success.
- Validate Data run `47809241995`: **success**.
- Deploy to GitHub Pages run `47809241955`: **success**.
- Pages build and deployment run `47809240760`: **success**.

### Kết luận Batch 3

- Có kiểm thử hồi quy cho hành vi hủy tải offline và không ghi nhầm version marker khi tải chưa hoàn tất.
- Có kiểm thử Chromium cho dialog Cài đặt và sự hiện diện của các điều khiển offline/Memory.
- Các test này không chứng minh việc tải toàn bộ kho offline thành công trên mọi thiết bị/mạng; chưa thực hiện tải full dataset trong Browser E2E.
- Đợt 2 vẫn đang tiếp tục, chưa nghiệm thu. Đợt 3 chưa bắt đầu.


## Đợt 2 — Batch 4: kiểm chứng tiến trình RAG hiển thị trong luồng hỏi đáp công khai (2026-12-07)

### Phát hiện khi kiểm thử

- `MocAI.processQuery()` tạo một node tiến trình tạm thời có class `ask-result ask-rag-live` và `ask-intro` trước khi gọi dispatch RAG; node này được thay bằng thẻ trả lời sau khi xử lý xong.
- Lần thử đầu dùng `waitForSelector()` để đợi node tiến trình sau thao tác Enter. Browser E2E run `47809514061` thất bại vì node có vòng đời ngắn và đã bị thay thế trước khi Playwright polling thấy nó. Đây là giả định đồng bộ không phù hợp trong test, chưa phải bằng chứng node không được render.
- Kiểm tra trực tiếp `js/ai/moc-master.js` xác nhận node được tạo trước `await this.dispatch()`, và callback `onProgress` cập nhật nội dung node khi còn tồn tại.

### Điều chỉnh kiểm thử

- Thay cách chờ node tồn tại bằng `MutationObserver` được cài đặt trước khi nhấn Enter.
- Observer ghi nhận node `ask-rag-live .ask-intro` ngay khi được thêm vào DOM; sau khi thẻ trả lời xuất hiện, test ngắt observer và xác nhận tiến trình đã thực sự được render với nội dung không rỗng.
- Giữ nguyên assertion kết quả RAG cuối cùng và các stage retrieval/reasoning/validation.
- Commit test cuối batch: `b8eb56ea4c8c4b499ac12b7d94c3ed498b6066f0`.

### Validation trên code checkpoint `b8eb56ea4c8c4b499ac12b7d94c3ed498b6066f0`

- Browser E2E run `47809931446`: **success**; tiến trình RAG được quan sát trong DOM trước khi kết quả cuối được render.
- Native Runtime run `47809931570`: **success**; 87 tệp JS/MJS syntax-checked, 268 relative imports, 30 test files; **188/188 tests passed, 0 failed**.
- Validate Data run `47809931432`: **success**.
- Deploy to GitHub Pages run `47809931516`: **success**.
- Pages build and deployment run `47809929972`: **success**.

### Kết luận Batch 4

- Có bằng chứng Browser E2E cho trạng thái tiến trình RAG thực tế trong UI, không chỉ kiểm tra callback hoặc gọi trực tiếp dispatch.
- Không thay đổi production code trong batch này.
- Đợt 2 tiếp tục; các Batch 1–4 là các nhóm kiểm thử đã qua, không đồng nghĩa toàn bộ Đợt 2 đã hoàn tất.
- Đợt 1 chưa được nghiệm thu và cổng chuyển đợt theo thứ tự cố định chưa được xác nhận; Đợt 3 chưa bắt đầu.


## Đợt 2 — Batch 5: nâng cấp hạ tầng Browser E2E (2026-12-07)

### Thay đổi workflow `.github/workflows/browser-e2e.yml`

- Thêm cache Chromium bằng `actions/cache@v4`, dùng key theo hệ điều hành và phiên bản cache của browser.
- Cài `playwright` và `@axe-core/playwright`; khi cache hit vẫn cài các system dependencies của Chromium.
- Bỏ mọi cơ chế bỏ qua lỗi test; tiến trình E2E thất bại sẽ làm workflow thất bại.
- Thêm upload HTML report ở mọi kết quả chạy và upload failure evidence khi workflow thất bại.
- Giữ static server, quyền workflow tối thiểu `contents: read`, giới hạn thời gian chạy và bước dọn server.

### Thay đổi `tests/browser-smoke.mjs`

- Giữ runner Playwright trực tiếp bằng Node.js hiện có; không chuyển sang `@playwright/test` vì suite hiện tại không được viết theo Test Runner API.
- Bật Playwright tracing với snapshots, screenshots và sources; khi có lỗi lưu `test-results/trace.zip`.
- Bật video recording cho browser context; chỉ giữ video khi test thất bại.
- Khi thất bại, chụp screenshot toàn trang vào `test-results/screenshots/failure.png`.
- Tạo `test-results/report.json` và `test-results/report.html` với trạng thái, HTTP status, lỗi trang, lỗi console và kết quả accessibility.
- Chạy axe accessibility scan trên trang chủ. Ở batch này các vi phạm được ghi nhận làm baseline trong báo cáo, chưa đặt thành hard gate vì chưa có baseline được rà soát và phân loại.
- Không dùng thư viện icon; không thay thế hay sửa SVG đang có trong giao diện.

### Validation trên commit `34a0294cf67774a5c14adfbe42fea70fbc71680e`

- Browser E2E run `47811528079`: **success**.
  - Runtime Mộc hợp lệ; 11 capabilities, 11 agents.
  - 94 works, 82 authors, 218 indexed records.
  - Danh mục trang đầu có 5 thẻ.
  - Memory hai lượt thành công.
  - RAG trả nguồn `moc-native-grounded` và có đủ các stage retrieval, reasoning, validation.
  - Service Worker cache version `v1.5.7`; offline smoke thành công.
  - HTML report artifact đã upload thành công: [browser-e2e-html-report](https://github.com/thandanh83-sys/van_hien/actions/runs/47811528079/artifacts/16055676866).
  - Failure evidence upload được cấu hình chạy khi workflow fail; ở lần chạy thành công, bước này được skip đúng điều kiện.
- Native Runtime run `47811528095`: **success**.
- Validate Data run `47811528024`: **success**.
- Deploy to GitHub Pages run `47811528197`: **success**.
- Pages build and deployment run `47811526265`: **success**.

### Giới hạn và kết luận

- Batch này xác nhận pipeline và HTML report artifact hoạt động trên một lần chạy thành công; chưa có lần chạy lỗi có chủ đích để xác minh end-to-end quá trình thu thập screenshot/video/trace khi fail.
- Accessibility scan mới tạo baseline báo cáo, chưa kết luận website đạt chuẩn WCAG và chưa chặn CI theo số vi phạm.
- Đợt 2 tiếp tục; Batch 5 hoàn thành, chưa nghiệm thu toàn đợt. Đợt 3 chưa bắt đầu.


## Đợt 2 — Batch 6: xác minh và khắc phục khôi phục dữ liệu offline (2026-12-07)

### Phát hiện ban đầu
- Code checkpoint `abd667e14f0bb23f13be706942f32a007edfb696` có Browser E2E thất bại tại assertion offline bootstrap: `works=0`, `authors=0`, `indexedRecords=0`.
- Failure evidence artifact: `16055877886`; trace xác nhận lỗi xảy ra trong lần offline reload, không có page error hoặc console error được ghi nhận.
- Repo tham khảo `thandanh83-sys/thunghiem` dùng kiến trúc offline manager khác production. Chỉ tham khảo vòng đời tải/hủy/xóa và tiêu chí kiểm thử; không sao chép implementation.

### Sửa chữa và kiểm thử
- `js/main.js`: chuyển phần khởi chạy sang `initializeApplication`; nếu `DOMContentLoaded` chưa xảy ra thì đăng ký listener một lần, nếu đã xảy ra thì gọi bootstrap ngay. Mục tiêu là tránh bỏ lỡ khởi tạo trong lần reload từ cache/Service Worker.
- `tests/navigation-ui.test.mjs`: cập nhật regression contract để kiểm tra cả listener và nhánh khởi chạy ngay.
- `tests/browser-smoke.mjs`: sau offline reload, chờ vùng nội dung bách khoa thực sự được render trước khi kiểm tra trạng thái dữ liệu; tránh chỉ dựa vào việc import module trong một execution context có thể đang bị thay thế.
- Commits trực tiếp trên `main`:
  - `99a51ac5a46738b4c4e782c577580f2e4aa08089` — sửa bootstrap.
  - `244882fb5bd618899f48f25217b6ad3998ed21ec` — regression test bootstrap.
  - `8bda5c6304ffc88eb8d48f8b7b6a605be45375fd` — chờ DOM bootstrap trong offline E2E.

### Validation cuối trên code checkpoint `8bda5c6304ffc88eb8d48f8b7b6a605be45375fd`
- Browser E2E run `47816370053`: **success**.
  - HTTP 200; page errors 0; console errors 0.
  - Accessibility violations 0; axe passes 34, incomplete 2.
  - Mộc: 11 capabilities, 11 agents; 94 works, 82 authors, 218 indexed records.
  - Catalogue: 5 cards on first page.
  - Memory: 2 turns; contextual follow-up answered.
  - RAG: source `moc-native-grounded`; stages `retrieval`, `reasoning`, `validation`.
  - Offline reload and local knowledge bootstrap passed; offline factoid answer and source assertions passed.
  - HTML report artifact `16058207612`.
- Native Runtime run `47816370004`: **success**; all 189 JavaScript regression tests passed; syntax/import checks, Python compile, native path-safety, CLI and capability catalog passed.
- Validate Data run `47816370003`: **success**.
- Deploy to GitHub Pages run `47816370067`: **success**.

### Kết luận Batch 6
- Lỗi offline bootstrap được khắc phục và kiểm chứng lại bằng Browser E2E trên checkpoint nêu trên.
- Batch 6: **hoàn thành theo phạm vi lỗi offline và regression được xác định**.
- Đây không phải bằng chứng cho mọi thiết bị, mọi trình duyệt hoặc mọi điều kiện mạng; chưa thay thế kiểm thử đa trình duyệt/thiết bị vật lý và tải offline toàn bộ kho dữ liệu.

### Trạng thái Đợt 2
- Batch 1–6: các nhóm công việc đã ghi nhận hoàn thành.
- Đợt 2: **chưa nghiệm thu toàn đợt**; còn phải đối chiếu các hợp đồng API và ma trận tích hợp tổng thể với phạm vi nghiệm thu đã chốt.
- Đợt 1: vẫn chưa được nghiệm thu riêng. Theo quy trình thứ tự cố định, không công nhận chuyển cổng nghiệm thu khi Đợt 1 chưa đạt điều kiện kết thúc.
- Đợt 3: chưa bắt đầu.

## Đợt 2 — API compatibility review sau đối chiếu repo thử nghiệm (2026-12-07)

### Repository tham chiếu
- Đã kiểm tra cấu trúc và các hợp đồng trong `thandanh83-sys/thunghiem`, nhánh `main`.
- Các nguồn tham chiếu chính: `js/moc-ai.js`, `js/ai/capabilities/index.js`, `tests/moc-capability-public-api.test.mjs`, `tests/moc-capability-contract.test.mjs`, `tests/moc-capability-integration.test.mjs`, `tests/moc-capability-migration.test.mjs`.
- Repo thử nghiệm đã chuyển chuyên môn sang Capability thuần; production hiện vẫn có Capability adapter bọc AgentRegistry. Không thực hiện thay thế/xóa Agent trong đợt này vì cần migration đầy đủ cho import paths, manifests, service-worker precache và API tương thích; tránh migration nửa vời.

### Hợp đồng production được đối chiếu
- `js/main.js` đang gọi `MocAI.analyzePoem`, `analyzeWork`, `calculateFortune`, `synthesizeFortune`, `clearConversationMemory`.
- `js/ask-dao.js` đang gọi `MocAI.processQuery`, `cancelPendingQuery`.
- `MocAI` công khai thêm `parseIntent`, `analyzeInput`, `dispatch`, `validate`; `MasterAI` và `AIDispatcher` vẫn là alias cùng object.
- `MocAI.validate()` hiện kiểm tra AgentRegistry, CapabilityRegistry và skill registry; kết quả vẫn có `totalAgents` vì đây là hợp đồng tương thích đang tồn tại. Không đổi shape response.

### Thay đổi thực hiện
- Bổ sung test trong `tests/moc-orchestrator-contract.test.mjs` để khóa toàn bộ API Mộc đang được UI sử dụng và xác nhận hợp đồng đầu ra của `analyzePoem(string, options)`.
- Commit trực tiếp trên `main`: `aabccf833897bccbc586b416888cd05ad5e17bf0` — `test: lock Mộc UI public API compatibility`.
- Không thay đổi API production, ID, cấu trúc dữ liệu hoặc module runtime trong nhóm việc này.

### Kiểm thử và bằng chứng
- Test mới đã được commit nhưng **chưa có workflow run hoặc status check gắn với commit `aabccf833897bccbc586b416888cd05ad5e17bf0` tại thời điểm checkpoint này**.
- Không được đánh dấu nhóm test API mới là pass cho đến khi CI chạy trên đúng commit và có log.
- Browser E2E pass trước đó thuộc code checkpoint `8bda5c6304ffc88eb8d48f8b7b6a605be45375fd`, không tự động chứng minh commit mới đã pass.

### Việc tiếp tục
- Xác minh CI trigger/kiểm tra test mới trên đúng commit.
- Đối chiếu sâu các hợp đồng RAG, Memory, Search, OutputAI và luồng UI; bổ sung kiểm thử tích hợp thay vì chỉ test hình thức API.
- Đánh giá khác biệt kiến trúc Agent adapter ở production so với Capability-native trong repo thử nghiệm; chỉ migration khi có ma trận tương thích và bằng chứng hồi quy đầy đủ.
- Đợt 2 chưa nghiệm thu; Đợt 1 vẫn chưa nghiệm thu riêng; Đợt 3 chưa bắt đầu.

### Kết quả CI cho API compatibility contract (commit `aabccf833897bccbc586b416888cd05ad5e17bf0`)
- Validate Văn Hiến native runtime run `47820541209`: **success**. Bước `Run all JavaScript regression tests` thành công, bao gồm test mới trong `tests/moc-orchestrator-contract.test.mjs`.
- Validate Data run `47820541252`: **success**.
- Deploy to GitHub Pages run `47820541158`: **success**.
- Browser E2E không được kích hoạt cho commit test-only này theo path filter hiện tại (chỉ kích hoạt khi `tests/browser-smoke.mjs` thay đổi); không diễn giải là Browser E2E vừa được chạy lại.
- Sau khi ghi checkpoint, commit tài liệu hiện tại là `b38fb3e321112c9a2e8f36070fbd76bf532f3159`; CI runtime/data/deploy trên commit tài liệu mới hơn đang chạy/được kiểm tra riêng. Các bằng chứng test API thuộc code commit `aabccf8`, không phải commit docs.


## Đợt 2 — Batch 7: registry và compatibility layer (2026-12-07)

- `MocCapabilityRegistry` hiện đăng ký trực tiếp 11 implementation từ `js/ai/capabilities/`; method map, data scope, delegation và special detector được đọc từ metadata của từng capability.
- `MocCapabilityMap` giữ nguyên object triển khai gốc để instrumentation và regression tests quan sát cùng một implementation.
- `js/ai/agents/index.js` trở thành compatibility facade được dẫn xuất từ Capability Registry; các đường dẫn module cũ chỉ re-export implementation mới, không còn chứa implementation độc lập.
- Mộc Master và InputAI chuyển sang registry Capability; SmartInputParser dùng intent patterns Capability và chỉ giữ compatibility lookup cho special detector để bảo toàn test/consumer cũ.
- Đã cập nhật manifest static assets và Service Worker precache cho implementation mới. Generator manifest có nhóm `js_capabilities`.
- Commit code hiện tại: `3a004a3688faf64334b20405306733ad5cd517f2`; commit thêm các implementation Capability: `00870a26c3fb1fe19661cb05142d29f1ae5a387b`.
- **Chưa nghiệm thu:** cần CI trên commit tích hợp mới, kiểm tra syntax/import, regression, manifest generation, offline cache và Browser E2E. Cần rà soát các consumer legacy còn chủ động dùng Agent facade trước khi loại bỏ compatibility layer.


## Đợt 2 — Batch 8: hoàn tất chuyển luồng nội bộ sang Capability-native (2026-12-07)

### Thay đổi trên `main`
- Chuyển `js/ai/smart-input-parser.js` sang lấy special detector trực tiếp từ `MocCapabilityRegistry.getCapabilityInfo('character')`; bỏ import AgentRegistry khỏi parser production.
- Chuyển `js/ai/input-ai.js` (parser diagnostic/compatibility) sang duyệt metadata và special detector của Capability Registry.
- Chuyển `js/ai/agent-context-provider.js` sang dùng `MocCapabilityMap` và `capabilities/agent-semantics.js`; không còn gọi AgentMap hoặc import semantics từ thư mục agents.
- Chuyển `js/audit.js` sang kiểm định Capability Registry làm nguồn chuẩn; thêm nhóm `js_capabilities` vào danh sách bucket được audit để các implementation canonical không bị bỏ sót.
- Giữ `js/ai/agents/` và `AgentRegistry/AgentMap` làm compatibility facade có chủ đích; test xác nhận mỗi legacy AgentMap entry là cùng object implementation với Capability Map, không phải implementation thứ hai.
- Bổ sung regression test cấm các production parser/context-provider phụ thuộc Agent compatibility facade.
- Không xóa public API legacy, không đổi signature các API UI, không đổi schema dữ liệu.

### Commits trực tiếp trên `main`
- `0d4a41e2881429e283a3471709788a2329259228` — parser production dùng Capability Registry.
- `11e858fc1b26cb284dc0adb20ab0ad3daaf02c75` — diagnostic InputAI dùng Capability Registry.
- `9b61749da46897cc6093d19051aa126bbe81e8e0` — context enrichment dùng Capability Map.
- `08482e4f59c447832cf294b1b545a12c440a824a` — audit dùng Capability Registry.
- `11ac1acdf955e40419d1bd3366b25c2930977064` — test khóa hợp đồng implementation và compatibility facade.
- `0ad700ef7e9e6da794c681d0c8443b5ff2a9212e` — sửa assertion test migration.
- `62c8253de6955896a9d69597fdd475210b06c4ef` — audit manifest bao gồm `js_capabilities`.

### Kiểm định
- Workflow push gắn với commit `62c8253de6955896a9d69597fdd475210b06c4ef`: Native Runtime, Validate Data, Auto Update Manifests, Browser E2E và Deploy to GitHub Pages đã được kích hoạt; tại thời điểm ghi checkpoint, các workflow còn đang chạy/pending.
- Chưa đánh dấu test hoặc deploy là PASS cho đến khi lấy được kết luận và log của đúng commit.
- Compatibility facade được giữ lại có chủ đích; chỉ được loại bỏ trong một thay đổi riêng sau khi chứng minh không còn consumer public/legacy cần nó.

### Kết luận Batch 8
- Đã chuyển các luồng parser, diagnostic, context enrichment và audit nội bộ sang Capability Registry/Map làm nguồn chuẩn.
- Phần migration code của Batch 8 đã được commit; nghiệm thu kỹ thuật vẫn chờ CI, Browser E2E và xác minh manifest trên đúng commit.
- Đợt 2 chưa nghiệm thu toàn đợt; Đợt 1 vẫn chưa nghiệm thu riêng; Đợt 3 chưa bắt đầu.


### Bằng chứng CI bổ sung cho Batch 8
- Native Runtime run `47823197558` trên code checkpoint `62c8253de6955896a9d69597fdd475210b06c4ef`: **success**; log xác nhận **192/192 JavaScript tests passed, 0 failed**.
- Browser E2E run `47823197682` trên cùng code checkpoint: **success**; runtime Mộc hợp lệ với 11 capabilities, 94 works, 82 authors, 218 indexed records; memory follow-up 2 lượt; RAG có retrieval/reasoning/validation; cache Service Worker `v1.5.8`.
- Validate Data run `47823197569`: **success**.
- Auto Update Manifests run `47823498131` sau khi bổ sung kiểm định bucket: **success**; log xác nhận `js_capabilities` có 13 file và manifest validator yêu cầu bucket này, không chỉ giữ như key tùy chọn.
- Validate Data run `47823498217`: **success**.
- Deploy run `47823197581` và `47823498165` bị **cancelled** trong lúc các commit liên tiếp cập nhật; chưa có bằng chứng deploy success cho code checkpoint này. Cần một lượt deploy cuối trên commit ổn định.

### Kết luận cập nhật
- Luồng nội bộ parser, InputAI, context enrichment và audit đã chuyển sang Capability-native; manifest generator và CI validator cũng nhận diện bucket `js_capabilities` như nhóm bắt buộc.
- **Migration code + regression + Browser E2E + manifest validation đã qua trên checkpoint đã nêu.** Deploy production cuối và rà soát toàn bộ consumer legacy/public vẫn là điều kiện chưa khép lại.


## Memory — rolling window 10 lượt (2026-12-07)
- `js/ai/memory-engine.js` hiện đặt `MAX_HISTORY = 10`; mỗi lượt hoàn tất được thêm vào cuối lịch sử. Khi thêm lượt thứ 11, `saveTurn()` loại đúng phần tử cũ nhất bằng `splice(0, data.history.length - MAX_HISTORY)`, giữ lại lượt 2–11.
- Cơ chế này đã có trong implementation trước thay đổi; bổ sung regression test tường minh tại `tests/memory-dialogue-literary.test.mjs` để khóa hợp đồng 10 lượt, lượt 11 loại lượt 1, lịch sử luôn tối đa 10.
- Native Runtime run `47826468025`: **success**, log xác nhận **193/193 tests passed, 0 failed**; subtest rolling-window pass.
- Validate Data run `47826467809`: **success**.
- Deploy to GitHub Pages run `47826467855`: **success** trên code commit `04eff7000eab4256e5dcf07661b1c35b52fdbbff`.
- Commit test: `04eff7000eab4256e5dcf07661b1c35b52fdbbff`.


## Đợt sửa chữa toàn diện — Batch 1: Browser sanitizer verification (2026-12-07)

### Phạm vi và phát hiện
- Đối chiếu remediation audit ngày 2026-12-04 cho thấy nhánh DOMParser allowlist của `js/ai/html-sanitizer.js` mới có kiểm thử fallback escape trong Node; nhánh trình duyệt thực tế chưa có regression assertion chuyên biệt.
- Đây là khoảng trống kiểm thử bảo mật đã được ghi nhận trước đó; không kết luận sanitizer có lỗ hổng thực thi chỉ từ việc thiếu test.

### Thay đổi
- Bổ sung vào `tests/browser-smoke.mjs` kiểm thử trực tiếp nhánh DOMParser: loại script/iframe/img, loại event-handler attributes, loại javascript: href, giữ định dạng được allowlist và giữ liên kết HTTPS hợp lệ.
- Không thay đổi mã production, API, ID, schema dữ liệu, manifest hoặc Service Worker.
- Commit trực tiếp trên `main`: `fe26be8d8b1411983914bc4299bc78fa3896aeb1` — `test: cover browser DOMParser sanitizer allowlist`.

### Bằng chứng kiểm thử trên đúng commit
- Browser E2E run `47830359953`: **success**; bước `Run browser smoke and Mộc integration tests` thành công; HTML report artifact `16064731201`.
- Native Runtime run `47830359969`: **success**; 193/193 JavaScript tests passed, 0 failed; syntax/import checks thành công (99 JS/MJS files, 290 relative imports); Python compile, native path-safety, CLI và capability catalog thành công.
- Validate Data run `47830359952`: **success**.
- Deploy to GitHub Pages run `47830359725`: **success**.

### Kết luận và phần còn mở
- Batch 1 hoàn thành trong phạm vi bổ sung browser regression test cho sanitizer.
- Đây không phải xác nhận toàn bộ ứng dụng đã an toàn hoặc toàn bộ repository đã hết lỗi.
- Tiếp tục rà soát từng nhóm mã nguồn, Python/workflows, dữ liệu, giao diện, runtime, API consumer và các khoảng trống kiểm thử còn lại; sửa đến đâu chạy kiểm thử phù hợp đến đó.
- Đợt 1 của kế hoạch ba đợt vẫn chưa được nghiệm thu; Đợt 2 chưa nghiệm thu toàn đợt; Đợt 3 chưa bắt đầu. Không thay đổi trạng thái nghiệm thu chỉ vì Batch 1 này đã pass.


## Đợt sửa chữa toàn diện — Batch 2: kiểm thử vòng đời dữ liệu offline production (2026-12-07)

### Phạm vi
- Đối chiếu khoảng trống đã ghi ở checkpoint với repo thử nghiệm `thunghiem`: production có logic tải/hủy/xóa riêng trong `js/offline.js`, nhưng chưa có test lifecycle chuyên biệt tương ứng.
- Chỉ tham khảo kịch bản kiểm thử ở repo thử nghiệm; test mới import trực tiếp implementation production `js/offline.js`, không copy module offline-manager từ repo thử nghiệm.

### Thay đổi
- Thêm `tests/offline-lifecycle.test.mjs` với 4 kịch bản:
  1. Xóa thư viện offline nhưng giữ cache shell/runtime của Service Worker và tùy chọn cá nhân.
  2. IndexedDB clear thất bại thì fail-closed, giữ cache và version marker.
  3. Hủy tải dừng trước batch tiếp theo, không ghi version marker hoàn tất.
  4. Cache write thất bại thì kết quả partial và không ghi version marker hoàn tất.
- Không thay đổi production runtime, API, ID, schema dữ liệu hoặc Service Worker.
- Commit trực tiếp trên `main`: `576536a75059298f9f9179bd2b829fe654586cd7` — `test: cover production offline download and clear lifecycle`.

### Bằng chứng CI trên đúng commit
- Native Runtime run `47831150755`: **success**; 197/197 JavaScript tests passed, 0 failed; 100 JS/MJS files và 293 relative imports được kiểm tra.
- Bốn test offline lifecycle mới đều pass (subtests 133–136 trong log).
- Validate Data run `47831150731`: **success**.
- Deploy to GitHub Pages run `47831150724`: **success**.
- Browser E2E không được kích hoạt bởi thay đổi test-only không sửa `tests/browser-smoke.mjs`; không diễn giải là vừa chạy lại Browser E2E.

### Kết luận
- Batch 2 hoàn thành trong phạm vi khóa các hợp đồng tải/hủy/xóa offline hiện tại của production.
- Đây là kiểm thử bằng mock Cache API/IndexedDB ở Node; chưa thay thế browser E2E cho tải thật, hủy thật, quota/storage pressure hoặc thiết bị di động.
- Đợt 1 và Đợt 2 vẫn chưa nghiệm thu toàn đợt; Đợt 3 chưa bắt đầu.


## Đợt 2 — Batch 3: kiểm thử hủy tải và xác nhận xóa offline qua giao diện (2026-12-07)

### Phát hiện và sửa chữa
- Mở rộng Browser E2E để thao tác trực tiếp trên Cài đặt: chạy tải offline với manifest thử nghiệm 8 tệp, hủy khi 5 yêu cầu đầu đang chạy, xác nhận không tải batch thứ hai, không ghi version marker hoàn tất và cache của batch đã hoàn tất vẫn được giữ.
- Kiểm thử giao diện xác nhận xóa offline bằng cách mở hộp thoại, chọn Hủy và xác nhận cache người dùng không bị xóa.
- Browser E2E phát hiện lỗi production: `index.html` khai báo hộp thoại `<dialog id="custom-modal">`, nhưng `showAlert()` và `showConfirm()` trong `js/utils.js` lại tìm `custom-modal-overlay`. Cả hai hàm vì vậy rơi về alert/confirm mặc định của trình duyệt thay vì hộp thoại tùy chỉnh.
- Sửa hai selector trong `js/utils.js` về `custom-modal`.
- Thêm `tests/modal-ui.test.mjs` để kiểm tra showAlert, xác nhận/khước từ showConfirm và vòng đời mở/đóng dialog.
- Sửa Browser E2E để xác nhận thông báo Hủy và hộp thoại xác nhận qua đúng dialog; chỉ kiểm tra trạng thái nút tải sau khi người dùng đóng thông báo.

### Files changed
- `js/utils.js`
- `tests/modal-ui.test.mjs` (mới)
- `tests/browser-smoke.mjs`

### Commit trail
- `a0bee84bc17e9a62b5d0fbd34ebe72998cd41bc0` — thêm kiểm thử hủy tải qua giao diện; bản đầu sử dụng network route và chưa kết luận do request của Service Worker không được Playwright route theo cách giả định.
- `6473872b9395a858a7548b83cc7f155502cf4847` — cô lập fixture bằng fetch stub trong trang; lần Browser E2E đầu phát hiện hộp thoại thông báo không mở theo selector mà test đang chờ.
- `2f17c38fca900aa005f7fd5ebf31fa75508ba873` — sửa selector custom modal trong production.
- `553a1130cfa35828de6bb1360748537b4593d797` — cập nhật Browser E2E sang dialog ID thực tế.
- `a21245e1629a09f81903b25a0cef3b090f8f7156` — thêm unit test hợp đồng modal.
- `93b06962672bdb3f0a186e7e2f8212b4ea909f8d` — bổ sung Browser E2E cho xác nhận xóa offline; CI phát hiện lỗi dấu nháy trong assertion test, không phải lỗi production.
- `e591a2d294e8897dc8b814727da6f2cdf00e7af6` — sửa cú pháp assertion; Browser E2E sau đó cho thấy trạng thái nút chỉ được khôi phục sau khi hộp thoại thông báo đóng.
- `8abae2d0c6e8393b031d5b373282b4c959848c95` — điều chỉnh thứ tự kiểm thử, chờ đóng hộp thoại trước khi xác nhận trạng thái cuối.

### Validation trên code checkpoint `8abae2d0c6e8393b031d5b373282b4c959848c95`
- Native Runtime run `47834768936`: **success**; JavaScript syntax/import checks, **198/198 JavaScript regression tests passed**, Python compile, native path-safety, CLI và capability catalog đều success. Test modal mới pass (subtest 126).
- Validate Data run `47834768884`: **success**; detail structure, metadata/content completeness, integrity và generated system map đều success.
- Browser E2E run `47834768946`: **success**. Chromium smoke xác nhận:
  - Mộc: 11 capabilities, 11 agents tương thích; 94 works, 82 authors, 218 indexed records.
  - Danh mục trang đầu: 5 thẻ.
  - Memory: câu hỏi tiếp nối thành công, lịch sử 2 lượt.
  - RAG: nguồn `moc-native-grounded`, đủ stage retrieval/reasoning/validation.
  - Hủy tải offline: dừng sau batch đầu 5/8, không ghi version marker hoàn tất; trạng thái nút trở lại bình thường sau khi đóng thông báo.
  - Xác nhận xóa offline: dialog tùy chỉnh hiện đúng; chọn Hủy giữ nguyên cache.
  - Service Worker cache `v1.5.8`; offline reload và Mộc từ cache thành công.
- Deploy to GitHub Pages run `47834768984`: **success**.
- HTML Browser E2E report artifact: https://github.com/thandanh83-sys/van_hien/actions/runs/47834768946/artifacts/16066343215

### Giới hạn
- Các tệp tải trong bài test vòng đời là fixture có kiểm soát; đây không phải tải toàn bộ kho dữ liệu thực tế hoặc kiểm thử quota/storage pressure trên thiết bị di động.
- Browser E2E là Chromium headless với viewport mô phỏng; chưa thay thế ma trận đa trình duyệt/thiết bị vật lý.
- Batch này đóng lỗi hộp thoại tùy chỉnh và bổ sung kiểm thử giao diện hủy/xác nhận xóa offline; không đồng nghĩa toàn bộ Đợt 2 đã nghiệm thu.



## Đợt 2 — Batch 4: kiểm thử xóa trí nhớ hội thoại qua giao diện (2026-12-07)

### Phạm vi
- Mở rộng Chromium Browser E2E để đi qua nút `Xóa Trí Nhớ Hội Thoại` trong Cài đặt, không gọi trực tiếp API xóa từ test.
- Sau luồng hội thoại nhiều lượt, kiểm tra:
  - Chọn Hủy trong hộp thoại xác nhận thì `vandao_memory_v2` vẫn được giữ nguyên.
  - Chọn Đồng ý thì Mộc xóa key trí nhớ hội thoại.
  - Hộp thoại thông báo thành công xuất hiện và có thể đóng bằng nút Đóng.
- Không thay đổi logic MemoryEngine, schema lưu trữ hoặc API công khai; batch này chỉ bổ sung kiểm thử tích hợp trình duyệt.

### Files changed
- `tests/browser-smoke.mjs`

### Commit
- `2242dede9d04c49f39609a31a1f6eed4b463dbf8` — test: verify conversation memory clear through settings UI.

### Validation trên code checkpoint `2242dede9d04c49f39609a31a1f6eed4b463dbf8`
- Native Runtime run `47835415086`: **success**; toàn bộ JavaScript syntax/import, regression tests, Python compile, native path-safety, CLI và capability catalog đều success.
- Validate Data run `47835415043`: **success**.
- Deploy to GitHub Pages run `47835414993`: **success**.
- Browser E2E run `47835414851`: **success**. Browser smoke tiếp tục xác nhận Mộc 11 capabilities, 94 works, 82 authors, 218 indexed records; Memory hai lượt; RAG `moc-native-grounded` với retrieval/reasoning/validation; cache Service Worker `v1.5.8`; offline reload thành công.
- Các assertion mới xác nhận cả hai nhánh Hủy/Đồng ý của thao tác xóa trí nhớ hội thoại qua UI.

### Giới hạn
- Kiểm thử chạy trong Chromium headless với localStorage/IndexedDB của browser context CI; chưa phải kiểm thử trên thiết bị người dùng thật hoặc ma trận đa trình duyệt.
- Batch 4 hoàn tất trong phạm vi luồng xóa Memory qua UI; Đợt 2 chưa nghiệm thu toàn đợt.



## Đợt 2 — Batch 5: kiểm thử xác nhận xóa dữ liệu offline (2026-12-07)

### Phạm vi
- Bổ sung Chromium E2E cho nhánh người dùng xác nhận xóa dữ liệu offline, không chỉ nhánh chọn Hủy.
- Tạo fixture cache `vandao-core-v1.3.1` và version marker trong browser context CI.
- Thao tác qua giao diện Cài đặt → Xóa Dữ Liệu Offline → Đồng ý.
- Xác nhận:
  - Hộp thoại thông báo thành công xuất hiện.
  - Cache dữ liệu tải về `vandao-core-v1.3.1` bị xóa.
  - Marker `vandao_core_version` bị xóa.
  - Cache Service Worker `vandao-static-*` vẫn tồn tại.
- Luồng này thực thi `DictionaryDB.count()` và `DictionaryDB.clear()` trong Chromium thật; không mock IndexedDB.

### Files changed
- `tests/browser-smoke.mjs`

### Commit
- `abb088e1672b032a43a4da7e2f8482e694e8d723` — test: verify confirmed offline data clear in browser UI.

### Validation trên code checkpoint `abb088e1672b032a43a4da7e2f8482e694e8d723`
- Native Runtime run `47835777253`: **success**; JavaScript syntax/import checks, toàn bộ regression tests, Python compile, native path-safety, CLI và capability catalog đều success.
- Validate Data run `47835777207`: **success**.
- Deploy to GitHub Pages run `47835777277`: **success**.
- Browser E2E run `47835777274`: **success**; ngoài các luồng Mộc/Memory/RAG và offline reload hiện có, nhánh xác nhận xóa offline đã chạy thành công trong Chromium.
- Kết quả tổng hợp Browser E2E: Mộc 11 capabilities/11 agents, 94 works, 82 authors, 218 indexed records; trang danh mục 5 thẻ; Memory 2 lượt; RAG `moc-native-grounded` qua retrieval/reasoning/validation; Service Worker cache `v1.5.8`.

### Giới hạn
- Fixture chỉ kiểm tra một cache dữ liệu offline có kiểm soát; chưa mô phỏng quota cạn, storage bị khóa hoặc nhiều tab cùng ghi/xóa.
- Browser E2E không thay thế kiểm thử trên Safari iOS, Firefox hoặc thiết bị vật lý.
- Batch 5 xác nhận nhánh xóa offline trong browser; Đợt 2 chưa nghiệm thu toàn đợt.



## Đợt 2 — Batch 6: kiểm thử hủy RAG ở các điểm chờ bất đồng bộ (2026-12-07)

### Phạm vi
- Bổ sung ba kiểm thử cho hợp đồng hủy của `RagEngine.ask()`:
  1. Signal đã bị abort trước khi bắt đầu: trả `moc-rag-cancelled`, không phát tiến trình hoặc token.
  2. Abort khi `DataHub.search()` còn pending: kết quả truy xuất đến muộn bị loại bỏ, Native Mộc không chạy reasoning và không phát câu trả lời.
  3. Abort khi `DataHub.getDetail()` còn pending: lỗi AbortError được truyền qua nhánh hủy, không phát câu trả lời một phần.
- Không thay đổi code production hoặc chữ ký API. Các test khôi phục DataHub methods sau khi chạy.

### Files changed
- `tests/rag-context-forwarding.test.mjs`

### Commit
- `641f01cd4f9e4515300d223d8ccdaadada42e61b` — test: cover RAG cancellation during retrieval and detail loading.

### Validation trên code checkpoint `641f01cd4f9e4515300d223d8ccdaadada42e61b`
- Native Runtime run `47836451528`: **success**; **201/201 JavaScript regression tests passed**, toàn bộ syntax/import checks, Python compile, native path-safety, CLI và capability catalog đều success.
- Ba test RAG cancellation mới pass (subtests 166–168).
- Validate Data run `47836451707`: **success**.
- Deploy to GitHub Pages run `47836451522`: **success**.
- Browser E2E không được kích hoạt bởi thay đổi chỉ trong file test RAG. Browser E2E gần nhất trên code production không đổi, commit `abb088e1672b032a43a4da7e2f8482e694e8d723`, run `47835777274`: **success**.

### Giới hạn
- Các test hủy RAG sử dụng deferred promises và AbortController trong Node; chưa đo độ trễ hủy trên thiết bị yếu hoặc mạng chậm thực tế.
- Batch 6 tăng độ phủ hủy truy xuất/chi tiết RAG; không xác nhận toàn bộ chất lượng nội dung hoặc độ đầy đủ của mọi câu trả lời RAG.



## Đợt 2 — Batch 7: bảo toàn trạng thái hủy RAG qua bộ điều phối Mộc (2026-12-07)

### Phát hiện
- Rà soát luồng MocAI.dispatch() → RagEngine.ask() cho thấy RAG đã trả đúng sentinel { answer: '', source: 'moc-rag-cancelled', meta: [] }, nhưng bộ điều phối tiếp tục đưa kết quả rỗng qua normalizeResult().
- normalizeResult() biến kết quả điều khiển bị hủy thành câu trả lời lỗi chung. Điều này làm sai hợp đồng API của Mộc đối với caller gọi trực tiếp dispatch(), dù UI có thể đã loại kết quả cũ bằng request-version guard.
- Nhánh AbortError bị ném ra cũng có thể bị chuyển thành fallback lỗi chung thay vì trạng thái hủy.

### Sửa chữa
- Trong js/ai/moc-master.js, giữ nguyên sentinel hủy nếu AbortSignal đã abort, RAG trả moc-rag-cancelled, hoặc request không còn là request hiện hành.
- Bắt AbortError ở nhánh RAG và trả sentinel hủy; không lưu lượt hủy vào Memory.
- Bổ sung hai regression test vào tests/rag-context-forwarding.test.mjs: kết quả RAG đã hủy được giữ nguyên qua Mộc; AbortError được chuyển thành sentinel hủy.
- Không đổi chữ ký API, ID, schema dữ liệu hoặc logic truy xuất RAG.

### Commit
- 699fdca590e788e1572ab20370bdc2454c4684f7 — fix: preserve RAG cancellation through Mộc dispatcher.
- 8f641420be71e9c40480ab04732c4f8fa86adb1f — test: cover Mộc dispatcher RAG cancellation contract.

### Validation ban đầu
- Trên commit production 699fdca590e788e1572ab20370bdc2454c4684f7:
  - Native Runtime run 47840213326: success.
  - Validate Data run 47840213289: success.
  - Deploy to GitHub Pages run 47840213376: success.
  - Auto Update Manifests run 47840213208: success, không phát sinh thay đổi manifest.
  - Browser E2E run 47840213203: đang chạy tại thời điểm ghi checkpoint.
- Các kết quả trên commit production chưa bao gồm hai regression test được thêm ở commit 8f641420...; cần CI trên commit chứa cả code và test để xác nhận cuối cùng.
- Đợt 2 chưa nghiệm thu toàn đợt; Đợt 3 chưa bắt đầu.


### Cập nhật Batch 7 — hoàn tất phạm vi sửa mã (2026-12-07)
- Bổ sung guard ngay đầu internalHandle(): request có AbortSignal đã hủy hoặc isCurrent() trả false sẽ dừng trước khi phân tích/định tuyến.
- Bổ sung nhánh xử lý AbortError ở public MocAI.dispatch() để không biến trạng thái hủy thành câu trả lời lỗi chung, kể cả khi AbortError phát sinh ngoài RAG.
- Commit bổ sung: 4c9cf5c2c5c7b1912102b9c72f29212e04beb7e2 (early cancellation guard), 6fc66913d5d06295dae68fc5b1273bd0025e6462 (test already-aborted request), 998659ab70548120f88e98f7e1e0827ae95b0392 (clarify guard contract), 1effe762eec8f6b9292773e5c7f88e4d85ecaf7d (preserve AbortError across public dispatch).
- Tập regression mới có 3 kiểm tra ở cấp Mộc: sentinel cancellation được bảo toàn; AbortError được chuyển thành cancellation; request đã abort dừng trước khi gọi RAG.
- CI Native Runtime/Browser E2E/Deploy trên commit code 4c9cf5c... được khởi chạy, nhưng test commit 6fc669... được tạo ngay sau đó; do đó run khởi chạy ở thời điểm trước test commit không đủ để chứng minh ba regression test mới đã chạy. Các commit source tiếp theo chưa có run gắn chính xác trong kết quả truy vấn hiện tại. Không đánh dấu Batch 7 đã pass CI cho đến khi có run chứa cả code và test.
- Đợt 2 vẫn chưa nghiệm thu toàn đợt; Đợt 3 chưa bắt đầu.


### Bằng chứng bổ sung đã đọc trực tiếp từ log Native Runtime
- Run 47840603204 trên code commit 4c9cf5c2c5c7b1912102b9c72f29212e04beb7e2: **203/203 JavaScript tests passed, 0 failed**; hai regression test từ commit 8f641420... đã có trong snapshot và đã chạy thành công.
- Test thứ ba (request đã abort trước khi Mộc bắt đầu định tuyến), commit 6fc66913..., được thêm sau run 47840603204 nên chưa có bằng chứng CI riêng. Hai sửa chữa bổ sung ở public dispatch (commit 1effe762...) cũng được tạo sau run này.
- Browser E2E run 47840602928 trên snapshot 4c9cf5c... vẫn đang chạy tại lần kiểm tra cuối; không ghi nhận pass khi chưa có kết quả cuối.
- Checkpoint commit hiện tại trước mục cập nhật này: a57227691df78de721c3d51fbb0ff016e2f77f36. Source HEAD hiện tại: 1effe762eec8f6b9292773e5c7f88e4d85ecaf7d.


## Tổng hợp repo và bản đồ đường dẫn toàn dự án (2026-12-07)

### Hiện trạng đã lập chỉ mục
- Cây Git `main` được đọc bằng Git Trees API với `recursive=1`; không bị cắt cụt. Bản đồ repo được sinh lại từ `git ls-files`, nên chỉ đưa file được theo dõi trong Git vào inventory, không lẫn cache hoặc file local bị ignore.
- `docs/REPOSITORY_FILE_MAP.json` hiện liệt kê **383 đường dẫn file** trong **26 thư mục**, chia theo nhóm: application-code 69, assets 12, automation 10, build-and-validation-tools 9, data 218, documentation 5, native-runtime 14, root/configuration 8, styles 5, tests 32 và repository-map 1.
- Bản đồ ghi path chuẩn tương đối từ root, file ID, category, định dạng, kích thước byte và SHA-256. Bản thân map được liệt kê nhưng bỏ bytes/hash để tránh tự tham chiếu.
- Bộ quét tham chiếu tĩnh phát hiện **322 liên kết/import nội bộ** từ JS/MJS, HTML, CSS và Markdown; sau khi loại các ví dụ import nằm trong comment, **0 đường dẫn tham chiếu tĩnh chưa phân giải**.
- `data/manifests/system-map.json` vẫn là bản đồ chuyên biệt cho dữ liệu: 217 file dữ liệu, 235 record, 890 cạnh. 23 mục unresolved đều là `collective-or-anonymous-attribution` (Dân gian/Khuyết danh/Nhiều tác giả), được ghi rõ là quy thuộc tập thể có chủ ý, không phải đường dẫn hỏng hay dangling ID.

### Hệ thống xây dựng và cập nhật
- Thêm `tools/build_repository_map.py` với chế độ tạo map, `--check` để xác nhận map không stale và `--strict` để yêu cầu không còn tham chiếu tĩnh chưa phân giải.
- Mở rộng `.github/workflows/auto-update-manifests.yml` để tái tạo repository map sau thay đổi repo, kiểm tra map và commit map cùng các manifest khi cần. Bộ phát hiện thay đổi dùng `git status --porcelain`, bao gồm cả file map mới chưa được Git track.
- Bổ sung kiểm tra `python tools/build_repository_map.py --check` vào `.github/workflows/validate-data.yml` sau khi map đã được tạo.
- Cập nhật cây thư mục trong README để phản ánh các nhóm thư mục và công cụ hiện có; liên kết đến repository map đầy đủ và data system map riêng.
- Giữ nguyên phạm vi `static-assets.json` dành cho tài nguyên website/PWA; không đưa docs, tests, Python tools hoặc native prototype vào cache trình duyệt chỉ vì chúng nằm trong repository map.

### Sửa lỗi trong quá trình triển khai
- Lần chạy đầu phát hiện bộ quét đọc nhầm 3 ví dụ import trong block comment thành đường dẫn hỏng. Đã sửa bộ quét bỏ qua comment JavaScript; kết quả cuối là 0 unresolved static references.
- Lần validate trên commit nguồn trước khi workflow sinh map mới thất bại do map còn stale; workflow tự động sau đó đã sinh và đẩy map mới. Validate Data chạy theo sự kiện `workflow_run` trên HEAD mới đã thành công, gồm cả bước kiểm tra repository map.

### Commit và CI cuối cùng
- Builder: `96ff5280e10c1150beaca685921b72cebdc81abd`.
- Tích hợp workflow: `94120702c6e337a4c3bcb84c200f99961d1d6c52`, các sửa tiếp theo `5969f276a8d1c2507a12613d042f2507d962355b`, `60b77d7ea916ac74404c1ae22717b55c618c029d`, `ef2e6bb8f59cccb07ba6b55fc76c968b647116ef`.
- Loại comment mẫu khỏi path scan: `7d0c1af5a22c9acbc72d1e57de3eb21ab2cd0f50`.
- Sinh repository map: `0eb0c70c3934a808eeef06fded4982787ffe48b0`.
- Tài liệu cây repo: `f64353384a2dbeb7aaeed6e4608dc9a21bfc6444`.
- Auto Update Manifests run `47844069856`: success; sinh map và push commit `0eb0c70...`.
- Native Runtime run `47844070057`: success.
- Deploy run `47844070427`: success.
- Validate Data run `47844145546` trên commit map đã cập nhật `0eb0c70...`: success; cả `system-map` và `REPOSITORY_FILE_MAP` đều được xác nhận current.

### Giới hạn và trạng thái
- Đây là inventory của **file được Git theo dõi**, không bao gồm `.git/`, file bị ignore hoặc file chỉ tồn tại trên máy cá nhân.
- Path scan hiện kiểm tra import JS/MJS, tài nguyên HTML, URL CSS và liên kết Markdown; không khẳng định đã phân tích hết mọi chuỗi path động được ghép trong JavaScript/Python hoặc đường dẫn runtime sinh từ dữ liệu. Các luồng đó vẫn cần kiểm thử chức năng chuyên biệt.
- Không có thay đổi tên/di chuyển file trong batch này; không có căn cứ để đổi hàng loạt path hợp lệ. Thay vào đó, map chuẩn hóa inventory và xác nhận tất cả tham chiếu tĩnh đã quét đều phân giải.
- Batch tổng hợp repo/map đã hoàn thành và có CI xác nhận. Điều này không đồng nghĩa toàn bộ Đợt 2 hoặc dự án Văn Hiến đã nghiệm thu; Đợt 3 vẫn chưa bắt đầu.


### Mở rộng kiểm tra đường dẫn tài liệu và khóa CI ở chế độ nghiêm ngặt (2026-12-07)
- Mở rộng `tools/build_repository_map.py` để quét thêm đường dẫn file được ghi trong inline code của Markdown; đường dẫn loại này được hiểu từ repo root, không phải tương đối với thư mục chứa tài liệu.
- Không diễn giải các chuỗi path trong `docs/REVIEW_CHECKPOINT.md` như tham chiếu hiện hành, vì đây là nhật ký lịch sử có thể chứa tên file từ các thời điểm trước.
- Path scan phát hiện các đường dẫn kiểm thử đã cũ trong README và báo cáo remediation. Đã cập nhật README bỏ cây thư mục trùng lặp/lỗi thời và bỏ các tên test không còn tồn tại; báo cáo remediation trỏ sang các test hiện hành `tests/data-hub-rag-search.test.mjs`, `tests/master-agent-dispatch.test.mjs` và `tests/input-understanding-semantic-matrix.test.mjs`.
- Kết quả mới nhất: **383 file, 26 thư mục, 363 tham chiếu tĩnh, 0 unresolved**. Các tham chiếu gồm import JS/MJS, tài nguyên HTML, URL CSS, liên kết Markdown và đường dẫn file trong code spans Markdown.
- Đặt `--strict` cho cả bước build/check repository map trong Auto Update Manifests và Validate Data. CI từ nay thất bại nếu xuất hiện tham chiếu tĩnh nội bộ chưa phân giải.
- Auto Update Manifests run `47845888238`: success; lệnh build và check `--strict` đều đạt, map được sinh và đẩy lên main.
- Native Runtime run `47845353404`: success. Validate Data runs `47845963508` và `47846022514`: success; bước kiểm tra repository-wide map hoàn tất. Deploy run `47846022724`: success.
- Các thay đổi chính: builder `95cc08133d61ea47d4b6cf44bd4027584656c17d`, root-relative path handling `8741145dde7c9850f01b5bc06ebf3b3b8fabadbc`, README cleanup `4b2d160fc6414a772e65b9baa0655027a4574756`, remediation path update `0893d6b87c5fa106556e7eb5072b6e4b3cc56ff6`, strict workflow commits `26aec8ea58c1a71de23b8228daa55968ca024440` and `65f04759ed12c4d57ff422c66eac1ec5542bd8f4`.
- Batch bản đồ repo đã được kiểm định; không có đổi tên/di chuyển file hoặc thay đổi API/schema. Đợt 2 toàn dự án vẫn chưa nghiệm thu; Đợt 3 chưa bắt đầu.


### Chốt bản đồ repository tại HEAD (2026-12-07)
- HEAD đã kiểm tra trước checkpoint này: `bc60e7369aeb6482b14ce7c575e7eff72a05368e`.
- Git Trees recursive trên commit này trả về `truncated=false`, đúng **383 blob/file** và **26 directory**; khớp chính xác với `docs/REPOSITORY_FILE_MAP.json` (383 file, 26 thư mục).
- Map SHA: `b034a2a48c01f4bebb549f806598551243f9da8c`; 363 tham chiếu tĩnh, 0 unresolved.
- Validate Data run `47846636209`: success, bao gồm `build_data_map.py --check` và `build_repository_map.py --check --strict`.
- Deploy run `47846636293`: success.
- Sau lần ghi checkpoint này, Auto Update Manifests sẽ tái tạo repository map để cập nhật SHA-256 của chính checkpoint; lần kiểm tra cuối phải đối chiếu HEAD mới và CI tương ứng, không dùng lại map SHA cũ.


## Chuẩn hóa tên và phân tầng thư mục (2026-12-07)
- Chuyển các tài liệu thông thường sang tên kebab-case: `ai-routing-architecture.md`, `data-audit-2026-12-04.md`, `operational-architecture.md`, `van-hien-remediation-audit-2026-12-04.md`; bản đồ sinh tự động chuyển sang `docs/repository-file-map.json`. Giữ nguyên `docs/REVIEW_CHECKPOINT.md` vì đây là đường dẫn checkpoint điều phối đã dùng xuyên suốt lịch sử dự án.
- Chuyển prototype OM-0 khỏi thư mục gốc `runtime/` sang `experiments/om0/`; runtime JavaScript production của website tiếp tục ở `js/runtime/`.
- Gom cả ba kiểm thử riêng của OM-0 vào `tests/om0/`; các kiểm thử JavaScript và Python đều được quản lý từ cây `tests/`.
- Cập nhật workflow, capability catalog, README, architecture docs, map builder, đường dẫn checkpoint mặc định và cách nạp module Python trong test. Giữ nguyên tên file theo quy ước từng ngôn ngữ: JS kebab-case, Python snake_case, dữ liệu theo tên thực thể/ID.
- Không đổi public API, ID bản ghi hoặc schema dữ liệu; không đổi tên các tệp định danh bắt buộc của GitHub Pages; không sửa nội dung dữ liệu tác giả/tác phẩm.
- CI kiểm tra sau commit này là điều kiện xác nhận cuối cho batch; chưa ghi nhận kết quả trước khi workflow thực sự hoàn tất.


### Kết quả kiểm tra sau di chuyển/đổi tên (2026-12-07)
- Commit cấu trúc: `a3cabcc94761f541d57a52be9d4429ead39e2c54`; sửa liên kết tài liệu production: `f6e28eb7174d2c6f209f8cb7e04358c3c41cea88`; commit auto-generated manifest/map hiện tại: `55c4dc871f5ad696d054113f14420b2eaa980095`.
- Git recursive tree sau thay đổi: 383 file, 28 thư mục, `truncated=false`; không còn thư mục gốc `runtime/`. OM-0 nằm trong `experiments/om0/`, bài test OM-0 nằm trong `tests/om0/`.
- Repository map được sinh lại tại `docs/repository-file-map.json`: **383 file, 28 thư mục, 358 tham chiếu tĩnh, 0 unresolved**.
- Native Runtime run `47849962182` trên commit cấu trúc: success; 101 JS/MJS file được syntax-check, 295 relative imports được kiểm tra, **204/204 JavaScript test pass**, 14 Python path-safety/teacher-data tests pass, compileall, CLI và capability catalog đều pass.
- Browser E2E run `47849962359` trên commit cấu trúc: success. Deploy run `47849962201`: success.
- Lần CI đầu phát hiện hai vấn đề được xử lý riêng: (1) link web README bị thay nhầm từ `js/runtime/README.md` thành `js/experiments/om0/README.md`; đã khôi phục link production bằng commit `f6e28eb...`; (2) bản đồ sinh chưa kịp cập nhật trong snapshot Validate Data chạy song song, sau đó Auto Update Manifests run `47850350503` thành công, sinh/cập nhật manifest và map, đẩy commit `55c4dc8...`.
- Validate Data run `47850409388` trên commit map mới: success, bao gồm data integrity, data system map `--check` và repository map `--check --strict`. Deploy workflow_run `47850409357` trên cùng commit: success.
- Không sửa ID/schema của dữ liệu tác giả/tác phẩm. Các tên file theo loại ngôn ngữ được giữ nguyên quy ước; chỉ đổi những đường dẫn có lý do cấu trúc hoặc tên tài liệu chưa đồng nhất.
- Batch chuẩn hóa cấu trúc/tên file đạt các kiểm tra CI nêu trên. Đây không phải xác nhận hoàn tất toàn bộ Đợt 2 hay nghiệm thu dự án; Đợt 3 chưa bắt đầu.

### Cập nhật bản đồ toàn repository v1.1.0 (2026-12-07)
- HEAD được kiểm tra: `03b6058128bcd0d1cbabdda58d53b7afd5865d1e`; repository map blob SHA: `c40afb197a9acc5e0b1a8d7b1001e61547ae4d28`.
- Git recursive tree `truncated=false`: **384 file, 28 thư mục**; trùng khớp `docs/repository-file-map.json`.
- Repository map v1.1.0 ghi nhận **718 tham chiếu tĩnh, 0 unresolved, 2 optional references**. Phạm vi scanner bao gồm JS/MJS imports và root-path calls; Python first-party imports và sibling file literals; HTML/web manifest resources; CSS URLs/imports; Markdown links/code paths; JSON path literals; workflow path patterns và CLI commands.
- Đã thêm `docs/repository-map-guide.md`, cập nhật README và nâng `tools/build_repository_map.py`; map hiện tự kiểm kê cả chính nó nhưng bỏ hash/kích thước của map để tránh tự tham chiếu.
- Data system map vẫn là lớp độc lập: 217 file dữ liệu, 235 record, 890 quan hệ; 23 unresolved attribution entries là các trường hợp quy thuộc tập thể/khuyết danh đã được phân loại có chủ đích, không phải đường dẫn file bị lỗi.
- Validate Data run `47855303276` trên HEAD nêu trên: success; các bước data integrity, data system map `--check` và repository map `--check --strict` đều success. Deploy run `47855302706`: success.
- Giới hạn còn lại: static scanner không chứng minh mọi đường dẫn được ghép động khi chạy, đường dẫn từ biến môi trường/người dùng hoặc tài nguyên sinh sau runtime. Những trường hợp này cần regression/integration test chuyên biệt; không diễn giải `0 unresolved` thành bảo đảm tuyệt đối mọi đường dẫn động.
- Bản đồ PWA `data/manifests/static-assets.json` tiếp tục chỉ quản lý tài nguyên triển khai/cache offline; không mở rộng sang tài liệu, test hoặc công cụ phát triển.


## Kiểm kê toàn repository và xác minh đường dẫn (2026-12-07)

### Snapshot đã đối chiếu
- Source HEAD trước cập nhật checkpoint: `03b6058128bcd0d1cbabdda58d53b7afd5865d1e`.
- Git Trees API với `recursive=1`: `truncated=false`, **384 file/blob và 28 thư mục**.
- `docs/repository-file-map.json`: **384 file, 28 thư mục, 718 cạnh tham chiếu tĩnh, 0 tham chiếu nội bộ chưa phân giải, 2 tham chiếu tùy chọn**.
- Đã chuẩn hóa tiền tố `./` khi đối chiếu đường dẫn map với Git tree: **không thiếu file và không có đường dẫn map cũ** (0 missing, 0 stale).
- Các loại tham chiếu hiện được thống kê gồm JS/MJS imports, HTML resources, CSS resources, Markdown links/code paths, JSON path literals, Python imports/sibling paths, workflow path literals và web-root paths. Scanner không khẳng định mọi đường dẫn được ghép động lúc chạy.

### Xác minh manifest và map dữ liệu
- `data/manifests/static-assets.json`: 10 nhóm, 118 mục đường dẫn. Các nhóm có thể dùng chung tài nguyên nên có mục trùng; `./` là đường dẫn gốc hợp lệ, không phải file bị thiếu. Không phát hiện đường dẫn file/tài nguyên nội bộ bị hỏng.
- `data/manifests/data-version.json`: **216 file revision**, toàn bộ đường dẫn đều tồn tại trong Git tree.
- `data/manifests/system-map.json`: **217 file dữ liệu, 235 bản ghi, 890 cạnh**. 23 mục unresolved đều mang loại `collective-or-anonymous-attribution` (ví dụ Dân gian/Khuyết danh), được khai báo rõ là không tạo quan hệ tác giả cá nhân; đây không phải đường dẫn file hỏng hoặc ID cá nhân bị mất.
- Không đưa docs, tests, tools hoặc prototype OM-0 vào precache PWA chỉ vì chúng có mặt trong repository map.

### Kiến trúc và quy trình tạo map
- Giữ hai bản đồ độc lập: `docs/repository-file-map.json` cho inventory/đồ thị tham chiếu file; `data/manifests/system-map.json` cho hồ sơ văn học và quan hệ bản ghi.
- Nguồn inventory là `git ls-files`; builder `tools/build_repository_map.py` tạo file ID, directory ID, phân loại, định dạng, kích thước, SHA-256 và các cạnh tham chiếu. `--check` phát hiện map stale; `--strict` làm thất bại khi còn tham chiếu tĩnh nội bộ chưa phân giải.
- `tools/build_data_map.py` tiếp tục quản lý data graph; `tools/update_manifests.py` và workflow Auto Update Manifests cập nhật manifest/PWA map. Validate Data chạy kiểm tra map ở chế độ strict.
- Đã kiểm tra README và hướng dẫn vận hành: cấu trúc hiện tại phân tầng theo `.github/workflows/`, `assets/`, `css/`, `data/`, `docs/`, `experiments/om0/`, `js/`, `tests/`, `tools/` cùng các entry point PWA ở root. OM-0 được tách khỏi production runtime tại `js/runtime/`.

### CI quan sát được
- Native Runtime run **47855205275**: success trên commit mã nguồn `5e0c4dce09a695346bab92eb0914e2bf81a5838c`.
- Validate Data run **47855303276**: success trên snapshot map/manifest commit `03b6058128bcd0d1cbabdda58d53b7afd5865d1e`.
- GitHub Pages Deploy run **47855302706**: success trên cùng snapshot `03b6058128bcd0d1cbabdda58d53b7afd5865d1e`.
- Trước đó, Validate Data trên commit nguồn ngay trước khi auto-regenerate map đã thất bại do snapshot map/manifest chưa đồng bộ; workflow Auto Update Manifests đã sinh commit mới, sau đó Validate Data và Deploy chạy lại thành công trên HEAD mới.

### Quyết định cấu trúc và giới hạn
- Không đổi tên hoặc di chuyển thêm file trong batch này: đối chiếu map ↔ Git tree cho kết quả 0 missing/0 stale và static scan có 0 unresolved; đổi tên tiếp lúc này không có căn cứ và có thể phá API/import hoặc đường dẫn PWA.
- Không thay đổi public API, ID bản ghi, schema dữ liệu hay phạm vi precache. Hai đường dẫn master snapshot trong workflow tác giả/tác phẩm vẫn là đầu vào tùy chọn có kiểm tra tồn tại.
- Runtime path được tạo từ phép nối chuỗi, cấu hình hoặc dữ liệu cần được bao phủ bằng kiểm thử chức năng riêng; static scan không thay thế browser/offline E2E.
- Đây là xác minh inventory và tính toàn vẹn đường dẫn tĩnh tại snapshot trên, **không phải bằng chứng đã đọc/kiểm tra nội dung của toàn bộ 384 file**. Các mục rà soát nội dung còn lại tiếp tục theo danh sách chưa hoàn thành ở checkpoint.
- Sau cập nhật tài liệu này, Auto Update Manifests cần tái tạo repository map để SHA-256 của checkpoint phản ánh nội dung mới; phải xác minh lại Validate Data trên map mới trước khi xem batch map là ổn định.


### Kết quả tái tạo map và CI sau cập nhật checkpoint
- Commit cập nhật checkpoint: `2888e5d67590b37669cf916de62aab7ecac78f9f`.
- Validate Data lần chạy trực tiếp trên commit checkpoint (`47856141039`) thất bại duy nhất ở `python tools/build_repository_map.py --check --strict`: map cũ chưa chứa SHA-256 mới của checkpoint. Các bước audit cấu trúc, metadata, nội dung, integrity và `build_data_map.py --check` đều thành công.
- Auto Update Manifests run **47856140743**: success; tái tạo manifests và repository map, sau đó tạo commit `1dd178eccaace335f7a4b62a681fbb26b653ba50`.
- Trên commit map mới `1dd178e...`: map/tree đối chiếu **384 file, 28 thư mục; 0 missing, 0 stale; 718 cạnh tham chiếu tĩnh; 0 unresolved**.
- Validate Data run **47856230999**: success trên commit `1dd178e...`; Deploy run **47856231001**: success trên cùng commit.
- Kết luận: inventory, repository map, data-system map và revision/static-assets manifests đã đồng bộ tại snapshot `1dd178e...`. Nếu checkpoint tiếp tục thay đổi, workflow Auto Update Manifests phải tái tạo repository map theo cùng cơ chế; không dùng map hash của snapshot cũ.


## Chuẩn hóa kiến trúc Mộc — năng lực thống nhất, không có Agent độc lập (2026-12-07)

### Mô hình được xác nhận
- Mộc là bộ điều phối production duy nhất.
- `MocCapabilityRegistry` tại `js/ai/capabilities/index.js` là registry chuẩn; 11 mục đăng ký là **năng lực của Mộc**, không phải 11 Agent/model/actor độc lập.
- `js/ai/capabilities/` là nơi triển khai chuẩn. `js/ai/agents/`, `AgentMap`, `AgentRegistry`, tên symbol lịch sử và một số trường trả về cũ chỉ được giữ để tương thích nguồn/API; chúng không tạo thêm tầng điều phối, bộ nhớ hoặc mô hình.
- Parser, MemoryEngine, OutputAI, Native RAG, NativeMocCore và DataHub là engine/hạ tầng hỗ trợ Mộc, không phải một AI/Agent thứ hai.
- Cập nhật README, tài liệu routing/runtime và capability catalog để phân biệt rõ production runtime `js/ai/moc-master.js` + Native Core với prototype nghiên cứu `experiments/om0/`. Catalog liệt kê đủ 11 capability production cùng các supporting engine; không còn mô tả OM-0 như runtime website hay Mộc như mô hình LLM đã chạy.

### Phát hiện lỗi chạy trùng và sửa chữa
Finding:
- `runMultiPerspectivePipeline()` trong `js/ai/moc-master.js` gọi `MocCapabilityMap.analysis.analyze()`, đồng thời gọi riêng `khuc-tan-thuong.analyze()` và `goi-mo.analyze()`.
- Nhưng implementation chuẩn của năng lực `analysis` tại `js/ai/capabilities/analysis.js` đã gọi và tổng hợp hai năng lực thành phần này.
- Vì vậy cùng một lượt phân tích đã thực thi Khúc Tán Thưởng và Lời Gợi Mở hai lần, đồng thời ghép câu trả lời trùng trong báo cáo.

Repair:
- Pipeline Mộc chỉ gọi năng lực `analysis` một lần; năng lực này tự tổng hợp phần cấu trúc, Khúc Tán Thưởng và Lời Gợi Mở.
- Bỏ hai lời gọi riêng bị trùng và bỏ hai khối report lặp; phần output hiển thị một khối phân tích tổng hợp.
- Giữ các lời gọi `poetics.extractSymbols()` và `knowledge.findRelated()` như năng lực bổ trợ vì chúng cung cấp dữ liệu bổ sung khác, không chạy lại phần phân tích tổng hợp.
- Đổi tên các biến/hàm điều phối nội bộ từ Agent sang capability, cập nhật log và thông báo lỗi theo mô hình năng lực. Giữ trường `agentInsights` và `totalAgents` như alias tương thích; đồng thời cung cấp `capabilityInsights` và `totalCapabilities`.
- API UI, ID capability, định tuyến, schema dữ liệu và public compatibility facade được giữ nguyên.

### Kiểm thử hồi quy
- `tests/agent-deepening.test.mjs`: thêm kiểm thử đếm số lần gọi; xác nhận một lượt dispatch chỉ chạy đúng một lần `analysis`, một lần Khúc Tán Thưởng và một lần Lời Gợi Mở (được gọi bên trong capability tổng hợp); mỗi phần chỉ xuất hiện một lần trong báo cáo.
- `tests/master-agent-dispatch.test.mjs`: thay hợp đồng cũ yêu cầu ba Agent độc lập chạy song song bằng hợp đồng mới: Mộc chỉ gọi capability phân tích tổng hợp và không gọi lại hai thành phần của nó.
- Native Runtime workflow chạy toàn bộ JavaScript regression tests thành công trên commit `a562aa2e75b5ec43bb1f4f4d0f464e0fcc952fa6`.

### Các commit trong batch
- `23967c843f47bf2f3d8ecd32ab197b874e18fbac` — bỏ gọi trùng các năng lực trong pipeline Mộc.
- `24700fdcd01792f49427d8012cf92978cbc3435c` — thêm test xác nhận không chạy trùng.
- `a72a47278a5f130d6c07a3fd53db9f4da9426d1d`, `795da09135af8140fdce7733b114209e1b625292`, `f735dd300bc8ccb67aede0a0b76039e4860a9b7f` — đồng bộ tài liệu kiến trúc, runtime và README.
- `c4552f6c02342e4b669b1ba2c3a859dab113a312` — sửa capability catalog theo production architecture.
- `f451b34cbc48ace1b65900f34a526d63409cd6e9` — cập nhật kiểm thử cũ sang mô hình capability tổng hợp.
- `a562aa2e75b5ec43bb1f4f4d0f464e0fcc952fa6` — chuẩn hóa tên điều phối nội bộ và giữ alias tương thích.
- `d814d9f7cbadf9a7fbb25f04b2d2ca2dc2f3a656` — Auto Update Manifests tái tạo map và đồng bộ inventory.

### CI xác nhận
- Native Runtime run **47858937811**: success.
- Browser E2E run **47858937522**: success.
- Auto Update Manifests run **47858937495**: success.
- Validate Data run **47859031383** trên map mới `d814d9f...`: success.
- Deploy run **47858937505** và **47859028668**: success.
- Validate Data run **47858937457** trên commit mã nguồn trước khi map được tự sinh lại thất bại ở bước repository map stale; sau Auto Update Manifests, lần kiểm tra trên HEAD `d814d9f...` đã success.

### Trạng thái và giới hạn
- Batch xác nhận luồng phân tích tổng hợp không còn gọi trùng các năng lực thành phần.
- Repository map hiện tại: **384 file, 28 thư mục, 732 cạnh tham chiếu tĩnh, 0 unresolved, 2 optional references**; đối chiếu Git tree: 0 missing / 0 stale.
- Tên Agent cũ còn ở các compatibility facade, test legacy, tên trường hoặc tên một số symbol/file lịch sử. Không được diễn giải chúng thành Agent đang hoạt động độc lập; việc dọn sạch toàn bộ tên lịch sử mà không phá API cần thực hiện theo một batch tương thích riêng.
- Batch này không đồng nghĩa nghiệm thu toàn bộ Đợt 1/2/3 hoặc đã đọc/đánh giá nội dung của mọi file trong repository.


## Mộc-centric consolidation audit — 2026-12-08

Starting branch head observed: `367806580990dd301e89d0b26d44e41ad6254696`.

### Confirmed safe consolidation
- `js/ai/master.js` contained no independent orchestration logic; it only re-exported `MocAI` as `MasterAI` and `AIDispatcher` from `moc-master.js`.
- Updated `js/ai.js` to import those exports directly from `./ai/moc-master.js`, preserving the existing public names for callers that still depend on them.
- Deleted the redundant `js/ai/master.js` facade after updating its only production import.
- Commits: `ceb0bb79346c6d616b184487fa9e31150e2886d6` (direct import), `34c99a4ca66facefc90b8e2079b89edacdf37778` (delete facade).

### Findings — do not delete these yet
- `js/ai/agents/index.js` is a compatibility facade over the canonical `js/ai/capabilities/index.js`; it is still imported by `js/ai.js` and `js/network/index.js`, and current tests assert compatibility identity. Migrate those consumers and tests to `MocCapabilityRegistry` / `MocCapabilityMap` before removing the facade and its re-export files.
- The specialist implementations live under `js/ai/capabilities/`; they are not independent agents at runtime. Their current exported identifiers and metadata still carry legacy Agent terminology and need a compatibility-safe naming migration.
- `js/ai/capabilities/agent-semantics.js` contains shared context, normalization and evidence helpers imported by production capability modules and Mộc. It is functional shared infrastructure, not an obsolete Agent. Rename/migrate its path and imports before deleting any legacy-named copy.
- `js/ai/agent-context-provider.js` is not imported by the production entry flow found in this scan; references are limited to tests/docs/manifests. Its implementation fans out many specialist calls (including a separate analysis call) and can duplicate work. Its useful enrichment behavior must be compared with Mộc's current DataHub/Search/RAG/context pipeline; selectively integrate missing behavior into Mộc with execution-ledger deduplication, then retire this helper and its tests if no unique behavior remains.
- `js/ai/moc-hybrid.js` is a thin compatibility adapter to `MocAI.dispatch`, not a second router/cache. Confirm all consumers before removing it.
- `data/manifests/agents-manifest.json` and workflow/tool references are generated metadata. They must be migrated to a Mộc capability manifest generator before deleting the old manifest; do not hand-delete generated outputs.

### Current scope and safeguards
- The recursive Git tree at the starting checkpoint contained 384 blobs and was not truncated.
- This is a targeted architecture/file-dependency audit, not a complete semantic review of all 384 files.
- No Agent directory, capability implementation, provider, manifest, or runtime feature has been removed in this batch except the proven no-logic `js/ai/master.js` facade.
- Next work: migrate `js/ai.js` and `js/network/index.js` from Agent registry concepts to Mộc capability concepts; review provider enrichment feature-by-feature; then rename shared semantics and remove only proven redundant compatibility files. Run runtime, browser, manifest and deploy workflows after each cohesive batch.


## Tích hợp Mộc vào 10 module giao diện và vận hành — 2026-12-08

### Phạm vi theo ảnh người dùng cung cấp
- `js/ai.js`: public facade của Mộc; giữ nguyên các export tương thích.
- `js/ask-dao.js`: cổng câu hỏi/tìm kiếm giao diện gọi `MocAI.processQuery()`.
- `js/audit.js`: chẩn đoán DataHub và trạng thái trí tuệ.
- `js/config.js`: nguồn trạng thái/cấu hình nền.
- `js/main.js`: bootstrap và đăng ký module với Mộc.
- `js/offline.js`: adapter lưu trữ/cache offline.
- `js/render.js`: tầng trình bày.
- `js/router.js`: adapter điều hướng.
- `js/search.js`: chỉ mục và xếp hạng tìm kiếm duy nhất.
- `js/utils.js`: tiện ích dùng chung.

### Thay đổi trong batch
- `js/main.js`: đăng ký tường minh public AI facade (`js/ai.js`) và shared utilities (`js/utils.js`) vào system registry của Mộc. Hai module này không tạo bộ điều phối, registry năng lực hay thuật toán tìm kiếm mới.
- `js/audit.js`: chuyển kiểm định năng lực sang cổng `MocAI.validate()`; loại bỏ lần gọi kiểm định capability registry lặp và không còn truy cập registry chuyên môn trực tiếp.
- `tests/moc-orchestrator-contract.test.mjs`: bổ sung hợp đồng xác nhận các module trong ảnh được bootstrap đăng ký dưới quyền sở hữu Mộc và audit đi qua Mộc.
- Giữ nguyên public API, ID, schema dữ liệu, thuật toán search, giao diện, cache/offline và router adapter.

### Commits
- `70a65f5205f03c950ce390ad3a38b3a0c7e5d05d` — đăng ký AI facade và shared utilities.
- `acbc0481629597dc65b6733e22f3e86a76d52e7f` — đưa audit qua Mộc, bỏ kiểm định registry trùng.
- `bfb58f642531b65ac6cb0fea77196cbaae81c08f` — thêm hợp đồng kiểm thử.
- `b4d53a7695fc5d8044762e4a70b708b6aced14ce` — sửa assertion kiểm thử theo dạng literal ổn định.

### Trạng thái kiểm định
- Đã xác nhận các file được đọc trên nhánh `main` và các cập nhật đã được GitHub ghi nhận.
- Workflow run chưa được trả về tại thời điểm ghi checkpoint; chưa tuyên bố test/CI thành công.
- Repository map và các manifest sinh tự động cần được tái tạo/đối chiếu sau các commit này. Không coi batch hoàn tất cho đến khi Native Runtime, Validate Data, Browser E2E và Deploy (nếu được kích hoạt) có kết quả tương ứng.
- Tham khảo kiến trúc: `https://github.com/thandanh83-sys/thunghiem`. Chưa sao chép module từ nguồn thử nghiệm khi chưa xác minh từng khác biệt và lợi ích production.


## Batch: Tích hợp Mộc vào 10 tệp JavaScript theo danh sách ảnh

Code đã đối chiếu trên nhánh `main`:
- `js/ai.js`
- `js/ask-dao.js`
- `js/audit.js`
- `js/config.js`
- `js/main.js`
- `js/offline.js`
- `js/render.js`
- `js/router.js`
- `js/search.js`
- `js/utils.js`

Kết quả:
- Cả 10 tệp đã có trong repository và được `js/main.js` đăng ký vào `MocAI.registerSystemModule()`; `js/main.js` tự đảm nhiệm bootstrap/application-index. Không cần thêm một dispatcher hoặc agent song song.
- `js/ask-dao.js` chuyển truy vấn và hủy truy vấn qua `MocAI`; `js/audit.js` dùng `MocAI.validate()`; Search được Mộc khởi tạo qua `ensureSearchReady()`; Router được nối qua workspace adapter; Offline, Renderer và Utils được đăng ký theo vai trò riêng.
- Đối chiếu `thunghiem`: tham khảo mô hình Mộc điều phối và bản đồ hệ thống, nhưng không sao chép nguyên trạng vì repo thử nghiệm dùng cấu trúc thư mục khác.
- Phát hiện `MocAI.validate()` gọi `MocCapabilityRegistry.validate()` hai lần. Đã sửa để chỉ gọi một lần, giữ kết quả dùng chung và bắt lỗi ngay tại cổng kiểm định.
- Bổ sung regression test xác nhận đủ 10 đường dẫn đăng ký và xác nhận capability registry chỉ được gọi một lần, kể cả khi registry ném lỗi.

Commits:
- `1e1848dba843b57d42c3e3442a03d038621775ac` — sửa kiểm định trùng.
- `77fb1f5928b07f194ce2ccbbbd483dbd78088985` — bổ sung regression test.

Kiểm thử:
- Chưa có kết quả GitHub Actions hoặc commit status được trả về cho commit test ở thời điểm ghi checkpoint. Không đánh dấu batch đã vượt CI; cần xác minh bằng workflow thực tế.
- Phạm vi batch này chỉ xác nhận tích hợp/đăng ký 10 tệp và sửa lỗi kiểm định trùng; chưa phải nghiệm thu toàn bộ Mộc hoặc toàn bộ repository.


## Hợp nhất năng lực Hybrid vào Mộc — 2026-12-08

### Đối chiếu nguồn thử nghiệm
- Đã đọc lịch sử thunghiem tại commit 248788b4f471ce958f2475df7b985da4c9329487, nơi logic Hybrid 3 tầng cũ được thay bằng adapter tương thích gọi Mộc.
- Các nhánh chức năng cũ gồm tra cứu tác giả, liệt kê tác phẩm, tra thể loại, lọc tác giả theo quốc tịch, gợi ý theo tâm trạng và RAG.
- Trên van_hien/main, các nhánh tương ứng đã có nơi tiếp nhận trong SmartInputParser, handleFactoid, MocCapabilityMap.knowledge, MocCapabilityMap.literature, DataHub và Native RAG. Không chép lại router/template/cache cũ vì sẽ tạo xử lý trùng.
- js/ai/moc-hybrid.js tiếp tục là adapter tương thích ngược; không được coi là một bộ não/dispatcher độc lập.

### Thay đổi trong batch
- Thêm tests/moc-hybrid-parity.test.mjs để kiểm tra các luồng Hybrid cũ được Mộc tiếp nhận: tra cứu tác giả, liệt kê tác phẩm, thể loại, quốc tịch, gợi ý theo tâm trạng và RAG.
- Thêm kiểm tra tĩnh bảo đảm adapter Hybrid không sở hữu answer cache, template router, Agent router hoặc RagEngine riêng.
- Không thay đổi public API, schema dữ liệu hoặc production routing trong batch này; đây là bước bảo vệ parity trước khi dọn adapter lịch sử.

### Commit
- 949153e23dc9575eb6c79501f14576cdc91fa6e9 — thêm kiểm thử parity Hybrid → Mộc.

### Trạng thái kiểm định
- Commit đã được ghi trên main.
- GitHub chưa trả về workflow runs hoặc commit status cho SHA này; kết quả CI chưa được xác minh.
- Chưa tuyên bố hoàn tất hợp nhất/nghiệm thu toàn hệ thống. Nếu parity test phát hiện nhánh chức năng chưa được Mộc xử lý, phải tích hợp logic thiếu vào capability canonical tương ứng, không khôi phục Hybrid router độc lập.


## Chính sách tác quyền và gợi ý tác phẩm — 2026-12-08

### Thay đổi
- `js/ai/work-policy.js`: chuẩn hóa trạng thái tác quyền; xác thực ID chuỗi/số hữu hạn; từ chối bản ghi lỗi, trạng thái `unverified`, `draft`, `rejected` và trạng thái không nhận diện.
- Giữ tương thích với bản ghi danh mục cũ chưa có `authorshipStatus`; trạng thái `disputed` vẫn được phép khám phá/gợi ý nhưng nhãn hiển thị nêu rõ tranh luận.
- Bổ sung xử lý `anonymous`, `co-authored`, danh sách tác giả và dữ liệu tác giả không hợp lệ.
- Phân biệt rõ trạng thái tác quyền với `verificationStatus`; không tự suy diễn rằng tác phẩm có tác quyền tranh luận là bản ghi thư mục chưa xác minh.
- Thêm `tests/work-policy.test.mjs` cho ID, status normalization, trạng thái chặn/cho phép, tác giả mảng và dữ liệu lỗi.

### Commits
- `e51211d1f5338e3cf22877adba54313b55e954f3` — nâng cấp policy.
- `3f0da24ac5f66300be9f765a7fc6cc0860471de3` — thêm regression tests.

### Trạng thái kiểm định
- Đã xác nhận nội dung hai tệp được ghi nhận trên `main`.
- Chưa có workflow run trả về cho commit test; chưa xác nhận test thực thi thành công.
- Chưa mở rộng các nhánh hiển thị, DataHub hoặc capability khác sang status mới; cần kiểm tra toàn bộ nơi tiêu thụ `authorshipStatus` trước khi coi policy là chuẩn thống nhất toàn hệ thống.


## Completed batch: Mộc Unified Orchestrator and owned system capabilities

Code checkpoint:
- Implementation commit: `acc36d079a760d6aed7f663aba1757e26daa30c5`.
- Generated repository-map follow-up: `8021980a4b235ab17f875f78fe9f93ffbd3e2b95`.
- Branch: `main`; all changes were committed directly. No PRs or new source files were created.

### Architecture changes

1. `js/ai/moc-master.js`
   - Made `MocAI.dispatch()` the explicit end-to-end gateway for planning, execution, output-contract verification and memory persistence.
   - Added a bounded two-attempt execution loop. A retry occurs only for malformed output contracts; a missing evidence result is not relabelled as verified.
   - Deferred memory writes from the internal handler so a completed turn is persisted once, after the output contract passes.
   - Added `verifyResult()` and `getArchitectureStatus()` as observable Mộc APIs.
   - Added explicit planning trace entries and evidence-ID accounting.
   - Preserved cancellation as control flow rather than converting an empty cancelled result into an error answer.
   - Routed source-verification requests to Mộc-owned RAG before generic search fallback.
   - Let the Capability Registry expose specialist task detection while keeping generic search, recommendation and deep-analysis routes under Mộc's plan.

2. `js/ai/moc-hybrid.js`
   - Kept the legacy adapter as a compatibility boundary that forwards to `MocAI.dispatch()`.
   - Added the `moc-unified` orchestration marker; no second router or answer cache was introduced.

3. `js/main.js`
   - Registered the actual capability registry and implementation map with Mộc.
   - Registered Memory, Input Understanding, Native Mộc Core, RAG and Output as Mộc-owned system modules with explicit dependencies and health checks.
   - Made the AI facade depend on those registered modules, so the lifecycle coordinator checks the required services before marking the facade ready.

4. Regression coverage
   - Extended `tests/moc-orchestrator-contract.test.mjs`.
   - Updated `tests/master-agent-dispatch.test.mjs` for the async cache-compatibility contract.
   - Retained the existing production APIs and data schemas.

### Validation evidence

For implementation commit `acc36d079a760d6aed7f663aba1757e26daa30c5`:
- Native runtime workflow: **success** — 232 tests passed, 0 failed.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/47988229446
- Browser E2E — Mộc and public UI: **success**.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/47988229433
- GitHub Pages deployment: **success**.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/47988229482
- Auto-update manifests and repository map: **success**; generated follow-up commit `8021980a4b235ab17f875f78fe9f93ffbd3e2b95`.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/47988229452
- Data validation on the implementation SHA passed the data-structure, metadata, content and integrity checks with 0 errors and 0 warnings, but its final strict repository-map check ran before the parallel manifest workflow regenerated the map. After regeneration, Data validation on follow-up commit `8021980a4b235ab17f875f78fe9f93ffbd3e2b95` completed successfully (run `47988272554`). The checkpoint-document update was subsequently included in the auto-generated repository map by workflow run `47988410030` (manifest follow-up commit `98cfee64f4f2372c1eade07142429002651d1001`).

### Explicit implementation boundary

- The code now enforces one Mộc orchestration path and registers the existing native reasoning, retrieval, memory, input and output services as Mộc-owned modules.
- This does **not** mean a local LLM has been installed or connected. The existing local-model port remains unavailable until a real local model runtime is supplied and attached.
- `verifyResult()` checks the output contract and evidence identifiers. It does not claim to independently prove every factual statement; grounded RAG continues to use the Native Mộc Core's evidence and verification path.

This batch completes the requested Mộc orchestration integration, but it does not close the repository-wide audit or certify every file in the repository.


## 2026-12-08 — Hợp nhất cổng thực thi năng lực của Mộc (batch 1)

Mốc bắt đầu: `main` tại `abde2e92da8c058b0184fc18bab79ac9339d06b4`.

### Thay đổi trong batch
- Bổ sung `MocAI.createRequestContext()` làm API tạo ngữ cảnh thống nhất cho một lượt yêu cầu.
- Bổ sung `MocAI.invokeCapability()`: chỉ gọi method đã được `MocCapabilityRegistry` công bố; mọi lần gọi dùng cùng request context và ledger chống trùng Promise/kết quả.
- Chuyển `analyzePoem()` và `analyzeWork()` sang cổng gọi năng lực của Mộc thay vì gọi implementation trực tiếp.
- Bổ sung kiểm thử cho việc chia sẻ Promise khi hai lời gọi đồng thời cùng năng lực/method/target và từ chối method không đăng ký.
- Giữ nguyên các export tương thích `MasterAI`, `AIDispatcher`, API UI và cấu trúc dữ liệu hiện hữu.

### Phạm vi chưa được tuyên bố hoàn tất
Đây là batch đầu của quá trình hợp nhất, không phải bằng chứng toàn bộ hệ thống đã được chuyển xong. Các luồng Search, DataHub, RAG, Memory, Output, Router và các điểm gọi trực tiếp còn lại cần được lần lượt đưa qua hợp đồng điều phối chung; chỉ gỡ lớp tương thích cũ sau khi xác minh không còn consumer.

- `moc/native/om0/assistant.mjs`: native CLI hiện gọi `MocAI.dispatch()` thay vì chạy một vòng trả lời độc lập; OM-0 vì vậy đi qua cùng pipeline năng lực, bằng chứng và kiểm chứng của Mộc. Hàm `assistant.processText()` cũ vẫn được giữ để tương thích.

### Kiểm thử
- Đã bổ sung regression tests trong `tests/moc-orchestrator-contract.test.mjs`.
- Chưa có kết quả chạy Node test/CI cho commit này tại thời điểm ghi checkpoint; cần xác nhận workflow sau khi đẩy commit.


## 2026-12-08 — Hợp nhất cổng gọi năng lực và dịch vụ hệ thống (batch 2)

Mốc triển khai: `main` tại `57c57b575d875e5662ac0b66d18c073cebcc2567`.

### Thay đổi
- Mở rộng `MocAI.invokeCapability()` để gọi cả năng lực chuyên môn và dịch vụ hệ thống bằng cùng một cổng thực thi.
- Thêm allowlist method cho system module; module không thể gọi method không được công bố.
- Đưa DataHub, Search, Memory, RAG và Output vào cùng Request Context/Capability Ledger trong tuyến hỏi đáp production.
- Đăng ký Search bằng đúng `VDSearchEngine`, không dùng nhầm facade Mộc làm instance tìm kiếm.
- Dùng một instance RAG do Mộc sở hữu và tái sử dụng.
- Bổ sung regression test cho dedup dịch vụ hệ thống và chặn method ngoài allowlist.
- Cập nhật tài liệu kiến trúc.

### Bảo toàn
- Giữ API cũ `MasterAI`, `AIDispatcher`, `MocAI.processQuery()`, `MocAI.dispatch()` và các facade dữ liệu.
- Không xóa Agent/adapter tương thích trong batch này.
- Không thay đổi cấu trúc dữ liệu.

### Kiểm định
- Commit trước đó đã vượt qua workflow Validate Văn Hiến native runtime, Browser E2E và Deploy.
- Batch này cần chờ GitHub Actions chạy lại trước khi xác nhận tương thích toàn diện.


### Sửa kiểm thử tương thích sau batch 2
- Workflow native runtime phát hiện một kiểm thử kiến trúc còn yêu cầu biểu thức cũ `sharedRagEngine.ask`, trong khi RAG đã được chuyển qua `MocAI.invokeCapability('system:moc-rag', 'ask', ...)`.
- Cập nhật kiểm thử `tests/rag-optional-moc.test.mjs` để xác nhận cổng gọi mới và đồng thời cấm gọi RAG trực tiếp từ Master.
- Workflow Validate Data ban đầu chạy đồng thời với Auto Update Manifests nên đọc bản đồ cũ; lần chạy theo HEAD mới `568475a084e4d4947ade573c40be0302a095e2cb` đã thành công.


## 2026-12-08 — Chuyển các năng lực chuyên môn qua cổng gọi duy nhất (batch 3)

Mốc bắt đầu: `main` tại `0d557e1460b668095b3973840c84c23395b4c639`.

### Thay đổi
- Chuyển các lời gọi bất đồng bộ còn lại trong pipeline phân tích, factoid, so sánh, tri thức, thi pháp và định tuyến theo intent sang `MocAI.invokeCapability()`.
- Giữ hàm thực thi ledger ở tầng nội bộ dưới tên `executeMocTaskOnce()`; không còn đường gọi capability bất đồng bộ trực tiếp từ Master.
- Giữ helper đồng bộ nội bộ cho các năng lực con đồng bộ được Analysis sử dụng, nhưng vẫn chia sẻ cùng Request Context và ledger.
- Sửa chuỗi xử lý liên kết cảm xúc để chờ kết quả DataHub trước khi lọc danh sách.
- Bổ sung kiểm thử tĩnh bảo đảm không còn lời gọi `runMocTaskOnce()` trực tiếp trong Master.

### Kiểm định
- Batch 2: workflow native runtime đã thành công; kiểm thử kiến trúc RAG được cập nhật để phản ánh cổng gọi mới.
- Chờ workflow của batch 3 xác nhận toàn bộ hồi quy.


## 2026-12-08 — Chuẩn hóa các helper chuyên môn còn lại (batch 4)

Mốc bắt đầu: `main` tại `2ea102179d80b1d5c34a05fd95770501b2c2eb75`.

### Thay đổi
- Chuyển lời gọi `getQuickComment` và `findCommonThread` từ gọi trực tiếp implementation sang `MocAI.invokeCapability()`.
- Công bố `findCommonThread` trong metadata của năng lực `comparison`, để Mộc chỉ gọi được method đã đăng ký.
- Bổ sung kiểm thử xác nhận các helper được registry công bố và registry vẫn hợp lệ.

### Phạm vi
Các phương thức tiện ích đồng bộ thuần túy không tham gia luồng yêu cầu chính vẫn có thể được giữ làm helper nội bộ; không tạo một bộ điều phối mới.


## 2026-12-08 — Hoàn thiện allowlist method của các năng lực (batch 5)

Mốc bắt đầu: `main` tại `2703b97a486aa6f75b334e3374f5322e957dde21`.

### Phát hiện từ kiểm thử
Sau khi chuyển toàn bộ lời gọi pipeline qua cổng Mộc, kiểm thử phát hiện hai method đã được pipeline sử dụng nhưng chưa được khai báo trong metadata registry: `literature.getWorkInfo` và `poetics.extractSymbols`. Cổng mới đã chặn đúng các method chưa đăng ký, khiến tuyến phân tích chuyển sang fallback tìm kiếm.

### Sửa chữa
- Đăng ký `get-work-info → getWorkInfo` trong năng lực `literature`.
- Đăng ký `extract-symbols → extractSymbols` trong năng lực `poetics`.
- Bổ sung regression tests để xác nhận method được khai báo và registry hợp lệ.


## 2026-12-08 — Quan sát và kiểm kê quyền gọi (batch 6)

Mốc bắt đầu: `main` tại `683a1695991158f2edbfd3d461505629d92abf1e`.

### Thay đổi
- Bổ sung allowlist method vào `getSystemStatus()`.
- Bổ sung thống kê invocation gateway trong `getArchitectureStatus()`: số năng lực chuyên môn, số dịch vụ hệ thống và tổng method được phép gọi.
- Bổ sung kiểm thử hợp đồng cho bản đồ kiến trúc.
- Tài liệu hóa cách kiểm kê quyền gọi; registry vòng đời vẫn không được trao quyền lập kế hoạch.

### Kiểm định các batch trước
- Batch 5: workflow Validate Văn Hiến native runtime đã thành công.
- Browser E2E đã thành công trên commit `7ecec36fb423227dbfe9396af26e0b9fcea39330`.
- Validate Data và triển khai Pages đã thành công trên commit tự động cập nhật bản đồ `683a1695991158f2edbfd3d461505629d92abf1e`.


## 2026-12-08 — Hợp nhất luồng Fortune và cổng đồng bộ (batch 7)

Mốc bắt đầu: `main` tại `f05c77c4dc843bfbc7df9d4952dafc3dee1c14af`.

### Thay đổi
- Bổ sung `MocAI.invokeCapabilitySync()` cho các helper đồng bộ; dùng cùng registry, allowlist và Request Context ledger.
- Chuyển hai góc nhìn Fortune (`khuc-tan-thuong`, `goi-mo`) sang cổng đồng bộ của Mộc; giữ helper Fortune độc lập ở dạng tương thích khi được gọi trực tiếp.
- Cho luồng gieo quẻ trên trang chủ dùng chung một Request Context giữa `analyzeWork()` và `synthesizeFortune()`.
- Bổ sung `capabilityTarget` làm trường chuẩn trong InputUnderstanding, giữ `agentTarget` làm alias tương thích.
- Bổ sung kiểm thử Fortune và cổng đồng bộ.


### Làm sạch tên gọi và giữ alias tương thích
- Chuẩn hóa tài liệu/chú thích cũ từ Agent sang capability ở các vị trí đã chuyển đổi.
- InputUnderstanding phát hành `capabilityTarget` làm trường chuẩn; giữ `agentTarget` và `selectAgentTarget()` như alias tương thích để không phá consumer hiện hữu.


## 2026-12-08 — Loại bỏ dấu vết thuật ngữ Agent trong runtime (batch 8)

Mốc bắt đầu: `main` tại `8eebde6a13fa0a65cab843a6af3ae8996ece0263`.

### Thay đổi
- Chuẩn hóa tên gọi trong comment và tài liệu: các module chuyên môn được gọi là capability/năng lực do Mộc sở hữu.
- Cập nhật README, hướng dẫn runtime, tài liệu vận hành, Network, Service Worker và các chú thích liên quan.
- Giữ nguyên các tên/field legacy có consumer: `agentTarget`, `selectAgentTarget()`, `agent-guided-search`, `MasterAI`, `AIDispatcher`; chúng là alias/ID tương thích, không phải bộ điều phối độc lập.
- Xác nhận cây thư mục hiện tại không có tệp trong `js/ai/agents/`; không xóa module đang được sử dụng.


## 2026-12-08 — Đưa Router vào cùng cổng thực thi của Mộc (batch 9)

Mốc bắt đầu: `main` tại `b939b6012cb58dfd14a09141ec704c84037b2f39`.

### Thay đổi
- Chuyển `MocAI.switchView()` và `MocAI.navigateToRecord()` sang `MocAI.invokeCapability('system:ui-router', ...)`.
- Chuyển đăng ký bộ hủy tìm kiếm điều hướng sang `invokeCapabilitySync()`.
- Thêm built-in adapter dự phòng cho kiểm thử/nhúng độc lập; khi production đăng ký module, gateway ưu tiên đúng instance Router đã đăng ký.
- Cập nhật kiểm thử và tài liệu runtime.
- Giữ các API facade cũ; hai hàm điều hướng trả Promise như Router async hiện hành.


### Điều chỉnh kiểm thử bất đồng bộ cho Router
- Router production vốn dùng các hàm async; sau khi chuyển facade Mộc sang cổng invocation async, cập nhật kiểm thử để chờ Promise của `navigateToRecord()`.


## 2026-12-08 — Hợp nhất RAG và API dữ liệu/tìm kiếm qua cổng Mộc (batch 2)

Mốc bắt đầu: `main` tại `0fe4a8a8e138bf8c3ca7e1d348e550b3052efab4`.

### Thay đổi
- RAG nhận adapter gọi năng lực từ Mộc; trong luồng production, tìm kiếm, đọc metadata và tải detail đều đi qua `MocAI.invokeCapability()` với cùng Request Context.
- Giữ đường tương thích DataHub trực tiếp chỉ cho trường hợp khởi tạo RagEngine độc lập, không được dùng trong luồng production của Mộc.
- Chuyển các API công khai tìm kiếm/chỉ mục/metadata/graph/detail/cache của Mộc sang system capability gateway.
- Bổ sung `clearCache` vào allowlist DataHub tại bootstrap và builtin fallback để giữ API cache hoạt động.
- Bổ sung regression test cho đường RAG qua gateway và kiểm tra không còn gọi DataHub trực tiếp trong production retrieve.

### Trạng thái kiểm thử
- Các workflow tại commit trước: Native Runtime và Validate Data đã thành công; Browser E2E đã thành công ở commit tích hợp workspace navigation trước đó.
- Các workflow cho commit batch này sẽ được kiểm tra sau khi đẩy; chưa tuyên bố batch vượt kiểm thử trước khi có kết quả CI.


## 2026-12-08 — Hợp nhất adapter dịch vụ theo Request Context (batch 2)

Mốc bắt đầu: `main` tại `8433d217bc1f432cfda7ed783bbbac31836dae7b`.

### Thay đổi
- Bổ sung `createMocServiceContext()` làm adapter theo từng request cho DataHub, Search và Memory.
- `invokeCapability()` và `invokeCapabilitySync()` tự gắn adapter vào context của năng lực chuyên môn; không thay đổi signature API công khai.
- Các adapter gọi ngược về `system:data-hub`, `system:search`, `system:moc-memory` qua cùng cổng Mộc, dùng chung Request Context và ledger chống gọi trùng.
- Đưa `resolveIdFromQuery` và `getAllWorks` vào allowlist DataHub; bổ sung `DataHub.getAllWorks()` làm điểm truy cập tập trung cho danh sách tác phẩm.
- Bổ sung regression test xác nhận năng lực nhận adapter và việc đọc DataHub được ghi vào ledger request.

### Giới hạn batch
- Adapter đã được cung cấp cho các năng lực; các module chuyên môn sẽ được chuyển dần từ import trực tiếp sang `context.mocServices` trong các batch tiếp theo.
- Các truy cập phục vụ bootstrap, chẩn đoán độc lập và UI compatibility vẫn cần phân loại riêng; không xóa import chỉ dựa trên tìm kiếm chuỗi.
- Chưa tuyên bố toàn bộ hệ thống đã hợp nhất cho đến khi kiểm tra call graph, chạy đầy đủ test và xác nhận workflow.


## 2026-12-08 — Chuyển truy xuất dữ liệu của capability qua adapter Mộc (batch 3)

Mốc bắt đầu: `main` tại `9c49dbd8762433369ba8eea27f61f2fa14e4bad8`.

### Thay đổi
- Các capability Knowledge, History, Comparison, Character và Literature ưu tiên `context.mocServices.dataHub` thay vì gọi trực tiếp DataHub.
- Literature chuyển truy vấn chỉ mục qua `context.mocServices.search` khi được Mộc gọi trong request.
- `resolveAndFetch()` nhận adapter DataHub tùy chọn, giữ nguyên tương thích một tham số cho consumer cũ.
- Các lời gọi resolve/fetch trong Literature, History và Comparison truyền adapter request-scoped.
- Bổ sung kiểm thử hợp đồng tĩnh để ngăn tái xuất hiện những đường gọi trực tiếp DataHub trong các capability đã chuyển.

### Phạm vi còn lại
- Bộ phân tích đầu vào/NLP, một số helper lõi và giao diện còn các điểm đọc dữ liệu/bộ nhớ riêng; cần chuyển theo ngữ cảnh phù hợp.
- Không xóa import fallback để giữ khả năng chạy độc lập trong test/consumer cũ.


## Mộc system-capability integration — batch 1 (2026-12-08)

Scope: make registered system-module method allowlists authoritative and remove duplicated built-in method lists from the application entry point.

Files changed:
- `js/ai/moc-master.js`
  - Both async and sync invocation gateways now use a registered module's exact allowlist, including an intentionally empty list.
  - Built-in adapters are used only before a system module has been registered; registration can no longer silently inherit extra built-in methods.
  - Added `MocAI.getSystemCapabilityMethods(moduleId)` as the canonical source for built-in system-service method contracts.
- `js/main.js`
  - DataHub, Memory, RAG, Output, Search and UI Router registrations now obtain their method lists from Mộc's canonical contract instead of maintaining duplicate arrays.
- `tests/moc-orchestrator-contract.test.mjs`
  - Added a regression test proving that an explicit empty allowlist denies invocation and that the application entry point uses the canonical method contract.

Commits (directly on `main`):
- `d661dc05ead6aa7e3c21c31ddf41e7866306ca30` — authoritative async/sync system allowlists and canonical contract accessor.
- `5a597391b6bd764fcd585a878ce08dad211065e8` — entry-point registrations consume the canonical contracts.
- `5a70a74c764ac2f121676999ffc64d70b56a7fca` — regression test.

Validation:
- Source edits and blob SHA updates were accepted by GitHub.
- Automated workflow status for the final code commit must be checked before treating this batch as validated. No full repository audit or full-system merge is claimed by this batch.

Next integration work:
- Trace all direct DataHub/Search/Memory/Output/Router calls outside Mộc, distinguishing public compatibility APIs from internal execution.
- Unify lifecycle registration and invocation metadata without making data/assets/utilities artificial agents.
- Audit request-context propagation, deduplication keys, cancellation, error paths and verification evidence.
- Remove legacy dispatchers only after call-graph and compatibility tests prove they are unused.


### Batch 1 CI follow-up

- Runtime workflow on code/test commit `5a70a74c764ac2f121676999ffc64d70b56a7fca`: **success** (run 48038882961).
- Data validation on that same commit: **failure only at the strict repository-file-map freshness check**; all Python syntax, detail, metadata, content, data-integrity and data-system-map checks passed. The failure was caused by the source/test edits changing tracked-file hashes and sizes.
- Regenerated `docs/repository-file-map.json` for the four changed tracked files (`js/ai/moc-master.js`, `js/main.js`, `tests/moc-orchestrator-contract.test.mjs`, this checkpoint). The map refresh commit is `0e9d355f16e897fc1da4132f6828cc10ce3e56f1`.
- A new workflow run for the map-refresh commit was not returned by the Actions status endpoint at the time of this checkpoint update. Therefore the strict map check after regeneration is **not yet confirmed by CI**. The batch is not marked fully validated.
- Pages deployment for the code/test commit was cancelled; no deployment success is claimed.


## 2026-12-08 — Hợp nhất nhận thức đầu vào và truy cập Memory/DataHub (batch 4)

Mốc tích hợp trên `main` tại `3d4f6642c837a2f0b7b59183b76bc6b880a4722e`.

### Thay đổi
- Đăng ký adapter `system:moc-input` với allowlist chuẩn `parse` và `analyze`.
- Chuyển API `parseIntent()`, `analyzeInput()`, bước hiểu input trong dispatch và bước parse của UI `processQuery()` qua `invokeCapabilitySync()`.
- InputUnderstanding nhận Memory qua `options.mocServices.memory` cho việc đọc trạng thái hội thoại và phân giải follow-up.
- EntityExtractor nhận DataHub qua `context.mocServices.dataHub`; InputUnderstanding truyền Request Context xuống các bước trích xuất/tham chiếu.
- Chuyển `clearConversationMemory()` qua cổng `system:moc-memory`.
- Giữ fallback import trực tiếp cho consumer cũ chạy module độc lập không có Request Context.

### Kiểm thử
- Bổ sung kiểm thử allowlist Input và xác nhận Memory/DataHub được gọi qua adapter theo request.
- Chờ workflow Runtime và Browser E2E của commit tích hợp trước khi xác nhận batch ổn định.


## 2026-12-08 — Khép kín đường truy xuất thực thể trong Mộc (batch 5)

Mốc bắt đầu: `main` tại `2825dc23c624def8632f9f7e46ede469e4331624`.

### Thay đổi
- Chuyển các lần Mộc tự phân giải thực thể hội thoại qua `EntityExtractor` sang truyền adapter DataHub gắn với Request Context hiện hành.
- Loại bỏ import trực tiếp SmartInputParser/InputUnderstanding không còn cần thiết trong entry point sau khi bootstrap chuyển sang adapter Input do Mộc cung cấp.
- Bổ sung kiểm thử bảo vệ các điểm phân giải thực thể không bypass cổng DataHub.

### Phạm vi còn lại
Các module phụ trợ ngoài pipeline Q&A (ví dụ diagnostics, một số helper legacy và UI data loaders) vẫn cần phân loại theo call graph; không thể coi import tương thích là lỗi nếu không có bằng chứng consumer đã chuyển.


## Mộc input cognition integration — batch 2 (2026-12-08)

Finding:
- The `moc-input` system service was already registered and exposed through Mộc, and EntityExtractor/InputUnderstanding already supported injected `mocServices` adapters. However, the two production entry paths created `inputOptions` with only `requestContext`, so input understanding could fall back to direct MemoryEngine/DataHub access.

Repair:
- Both direct dispatch and UI `processQuery` now create one request-scoped Mộc service context and pass it, together with the shared memory snapshot, into `moc-input.parse/analyze`.
- This lets `InputUnderstanding` resolve memory through Mộc and lets `EntityExtractor` resolve entities through the request's DataHub adapter, while preserving standalone compatibility fallbacks for external callers/tests that do not inject a Mộc context.
- Added a regression contract test for both entry paths and the adapter boundaries.

Files changed:
- `js/ai/moc-master.js`
- `tests/moc-orchestrator-contract.test.mjs`

Commit:
- `39c8f3b737f07ebe2f990258b361935dc4c7f958` — input service propagation.
- `fdf11904dc41b91212b4f1a585bf44e72a075c8e` — regression test.

Validation pending: the new regression test must pass the runtime workflow before this batch is marked validated.


### Batch 2 CI follow-up

- Runtime workflow on initial regression-test commit `fdf11904dc41b91212b4f1a585bf44e72a075c8e`: **failure in the newly added test assertion only**. The test incorrectly expected `getSystemCapabilityMethods('moc-input')` to appear in `moc-master.js`; the canonical registration call correctly resides in `main.js`. All other 248 tests passed; syntax and import checks passed.
- Corrected the assertion to inspect `main.js` in commit `b0d5e37d6caa335cd65a5ef8b8a579bed254cc38`. A rerun is required before marking the batch validated.
- Data validation on the initial test commit failed only because the repository file map had not yet been refreshed for the latest tracked-file edits. The data structure, metadata, content, integrity and data-system-map steps passed.
- The repository map is refreshed after this correction; final CI status remains pending.


### Batch 2 final validation

- Runtime workflow on corrected regression commit `b0d5e37d6caa335cd65a5ef8b8a579bed254cc38`: **success** (run 48040250415). The corrected input-context regression and full JavaScript suite passed.
- GitHub Pages deployment on that commit: **success** (run 48040250413).
- Strict repository-map/data validation after map refresh commit `096ca137b6966f5fa1efc7d10dab07d558c23e24`: **success** (run 48040362420), including repository-wide map freshness and strict unresolved-reference check.

## Mộc UI service integration — batch 3 (2026-12-08)

- `js/render.js` now calls Mộc for accordion detail loading/cache clearing, metadata and relationship graph reads, encyclopedia search-index readiness/building and search execution.
- Removed direct DataHub and VDSearchEngine imports from the renderer; existing UI exports and synchronous helper contracts are preserved through Mộc's facade methods.
- Added a regression contract requiring the renderer to use Mộc service boundaries and forbidding direct DataHub/VDSearchEngine service calls in that file.
- Commits: `ea369d4fe575560ea0127deea64203adaa24a428` (renderer integration), `53c08a79fbf3b724b4e8998ea20bada4bef1f733` (regression test).
- Batch 3 runtime, map and deployment validation are pending; do not mark it complete until those checks pass.


### Batch 3 CI follow-up

- Initial runtime workflow on renderer/test commit `53c08a79fbf3b724b4e8998ea20bada4bef1f733`: **failure in the pre-existing accordion request-race test** because it asserted that a service call happened synchronously in the same stack. Mộc's unified async gateway intentionally schedules the service call in a microtask.
- Updated `tests/accordion-request-race.test.mjs` to await the gateway microtask before asserting request creation. The fix is commit `9c6467bc237d7d00215229986c97272d52719e84`.
- Runtime workflow on the fix commit: **all steps succeeded**, including all JavaScript regression tests, native source compilation, model path-safety tests, CLI checks and capability-catalog validation (run 48040997934; final job completion was still being reported at the time of this note).
- Strict repository-wide map/data validation on map-refresh commit `2710935d914bdf00caea1fba85eddafb7611a82d`: **success** (run 48040852549).
- The map commit's Pages deployment was cancelled by a subsequent push; deployment status for the latest code commit is pending.


## 2026-12-08 — Hợp nhất diagnostics và bộ dựng hội thoại (batch 7)

Mốc tích hợp trên `main` tại `716224e025d0aa0552fe94c51c23b6e2e68478a8`.

### Thay đổi
- Chuyển kiểm tra metadata/graph trong `audit.js` sang facade DataHub của Mộc.
- Chuyển render kết quả audit qua `system:moc-output`, giữ nguyên OutputAI implementation và các API tương thích.
- OutputAI truyền Request Context vào DialogueEngine; DialogueEngine nhận Memory qua adapter Mộc thay vì tự mở truy cập MemoryEngine trong tuyến render.
- Cổng Mộc truyền adapter cho đối số options thứ tư của OutputAI, không làm thay đổi ba đối số render hiện hữu.

### Kiểm thử
- Bổ sung regression contract cho đường diagnostics và hội thoại.
- Chờ Runtime/Browser E2E trên commit mới để xác nhận batch.


### Batch 3 final validation

- Runtime workflow on request-race test fix commit `9c6467bc237d7d00215229986c97272d52719e84`: **success** (run 48040997934). All JavaScript regression tests, syntax/import checks, native source compilation, path-safety tests, CLI checks and capability catalog validation passed.
- GitHub Pages deployment on the same commit: **success** (run 48040997935).
- Strict repository-wide map/data validation on map-refresh commit `c7657413afc4fb3edf9e4c6767dc9a74abba4772`: pending at the time of this checkpoint update.

## Mộc dialogue-memory integration — batch 4 (2026-12-08)

- `DialogueEngine` already accepted a request-scoped memory adapter through its options argument. The production `OutputAI.render` path did not forward the adapter attached by Mộc to the result object.
- `js/ai/output-ai.js` now forwards `result.mocServices` into `DialogueEngine.processConversation`, so dialogue context lookup and knowledge-gap logging use the same Mộc-owned memory service for the current request. Standalone calls retain the MemoryEngine compatibility fallback.
- Added a regression test for adapter usage and OutputAI forwarding.
- Commits: `559f091032aac30e7a577aaf6139a57f2e840874` (OutputAI forwarding), `5d07c9ae252044a4df5b4e5a396563606e743bd0` (regression test).
- `auditNetwork` already uses Mộc's metadata and graph facade methods; no duplicate audit path was introduced.
- Batch 4 validation pending.


## 2026-12-08 — Hợp nhất parser chẩn đoán tương thích và hoàn tất đường Memory nội bộ (batch 8)

Mốc tích hợp trên `main` tại `b6bfb78e540780ce98c4aff1f110bf5912d59a48`.

### Thay đổi
- InputAI được giữ lại như parser chẩn đoán tương thích, nhưng mọi truy cập Memory/DataHub của nó nhận adapter từ Mộc theo Request Context.
- Bổ sung `MocAI.getRequestServices()` làm facade lấy adapter theo request, không cấp quyền lập kế hoạch hay điều phối cho InputAI.
- Chuyển nhánh lưu Memory tương thích còn lại trong internal handler sang adapter Memory của Mộc; tuyến dispatch production vẫn chỉ ghi một lần sau kiểm chứng.
- Không xóa InputAI vì audit và các bài kiểm thử tương thích vẫn sử dụng API này.

### Kiểm thử
- Bổ sung kiểm thử bảo vệ InputAI không import hoặc gọi trực tiếp MemoryEngine và tiếp tục giữ hợp đồng kết quả.


### Batch 4 CI correction

- The first runtime run for the dialogue-memory change exposed two contract-test mismatches, not runtime defects: the existing contract requires OutputAI to forward its fourth `options` argument unchanged, and a legacy InputAI doc comment still contained the string `MemoryEngine` despite its implementation already using `MocAI.getRequestServices`.
- Corrected OutputAI to call `DialogueEngine.processConversation(query, result, options)`, preserving the established method signature and forwarding the gateway-injected service context.
- Clarified the legacy InputAI comment; its implementation already uses `mocServices.memory.resolveContext` and passes service options to EntityExtractor.
- Corrected the regression assertion to match the established OutputAI API.
- Commits: `211bee5757f9b575a0d467db1fc858ed35262379`, `b1c782d0ea4e7e25b193808ce1ebbb9ac45e4747`, `a312acea3fd5b329e9cdbd96d10c0c31fbc3bb58`.
- Runtime workflow for the corrected commit is pending; do not mark batch 4 validated yet.


### Batch 4 final validation

- Runtime workflow on corrected dialogue contract commit `a312acea3fd5b329e9cdbd96d10c0c31fbc3bb58`: **success** (run 48042331275).
- Strict data and repository-wide file/path map validation on map-refresh commit `8d382fa5b39260022c44cc4a7985c6309665bfad`: **success** (run 48042469401).
- The Pages deployment associated with the preceding test commit was cancelled by later pushes; a deployment containing all Batch 4 fixes is still required.

## Mộc invocation gateway consolidation — batch 5 (2026-12-08)

- Extracted capability lookup, authoritative allowlist enforcement, Request Context construction, service-adapter attachment and target inference into `prepareMocCapabilityInvocation`.
- Both `invokeCapability` and `invokeCapabilitySync` now use this same preparation function; only the async/sync execution and Promise guard remain separate.
- This removes duplicated authorization/context logic without removing either public API or changing their respective execution semantics.
- Added a regression contract preventing the two gateway methods from reintroducing separate resolution logic.
- Commits: `c5f7167872e7dc2afef881652235798a7b3b2ed4` (shared preparation), `331c35addc562321b605e998f5621ffad48babb0` (regression test).
- Runtime and strict map validation are pending.


### Batch 5 final validation

- Runtime workflow on shared-gateway regression commit `331c35addc562321b605e998f5621ffad48babb0`: **success** (run 48042843382).
- Strict data integrity, generated data-system map and repository-wide file/path map validation on map-refresh commit `1bfa5e04ff291701f4ba13f77444940f1498cb13`: **success** (run 48043145167).
- GitHub Pages deployment on the same map-refresh commit: **success** (run 48043145009).

## Consolidated architecture status after batches 1–5

Established:
- One production orchestrator: `MocAI`; `MasterAI` and `AIDispatcher` remain aliases to the same object for API compatibility.
- One specialist capability registry and one Mộc-owned system-module registry; no second dispatcher was introduced.
- Async and sync invocation APIs now share the same capability resolution, allowlist enforcement, request-context construction, adapter injection and target inference.
- Registered system modules own their exact method allowlists; built-in adapters are fallback-only before module registration.
- Main registrations use canonical method contracts from Mộc for DataHub, Search, Memory, Input, RAG, Output and UI Router.
- Request-scoped Mộc service adapters now reach input cognition, entity extraction, dialogue memory, encyclopedia search/detail/graph rendering, diagnostics and RAG retrieval.
- Same-key work within a request uses the shared request ledger; cancellation and public sync/async APIs remain in place.
- Runtime regression suite, strict data validation, generated data-system map, repository-wide file/path map and the latest Pages deployment all passed on the commits recorded above.

Compatibility boundaries intentionally retained:
- `RagEngine` can still use direct DataHub when instantiated without Mộc's `invokeCapability` adapter; production Mộc supplies that adapter. This preserves isolated consumers/tests without creating a production bypass.
- `InputAI` remains a diagnostic/legacy API but now obtains request-scoped services from Mộc; it is not the production router.
- Small diagnostic/utility paths such as `debugCore` and the legacy search-index helper still reference their underlying service directly; they are not used as production dispatch paths and should only be removed after external-consumer checks.

Remaining acceptance work (not claimed complete):
- Finish a repository-wide import/call graph review for every registered module and every remaining compatibility/diagnostic service call.
- Verify that all module descriptors have correct dependencies, initialization phases, health checks and meaningful method allowlists; lifecycle-only utilities/assets/data must not be fabricated as agents.
- Add or run end-to-end browser smoke coverage for search, Q&A, cancellation, follow-up memory, detail loading and offline behavior against the integrated main branch.
- Evaluate deduplication across semantically equivalent calls with different capability/method names; current request ledger deduplicates matching invocation keys, not all semantically equivalent operations.
- Remove or formally freeze legacy APIs only after call-graph evidence confirms no remaining external consumer.

This checkpoint records completed integration batches, not full-system acceptance. No data records or public IDs were intentionally changed.


## Mộc unification batch: request-scoped output and dialogue memory

Code checkpoint: `d5bfb325b04a1b8577e7f0a70b984b440a48afb4`.

Finding:
- `MocAI.processQuery()` invoked the registered `moc-output` renderer through the unified gateway, but supplied only `requestContext` to `OutputAI.render()`.
- `DialogueEngine.processConversation()` therefore fell back to the module-level `MemoryEngine` instead of using the current request's Mộc service adapter. This created a production memory access path outside the shared Request Context ledger during output composition.

Repair:
- Inject `mocServices: createMocServiceContext(requestContext)` alongside `requestContext` when Mộc invokes `system:moc-output.render`.
- Keep the direct memory fallback for standalone compatibility callers; production Mộc rendering now receives the request-scoped adapter.
- Add an orchestrator contract regression test and update the operational architecture description.

Files changed:
- `js/ai/moc-master.js`
- `tests/moc-orchestrator-contract.test.mjs`
- `docs/operational-architecture.md`
- `docs/REVIEW_CHECKPOINT.md`

Validation:
- Pending CI on the resulting commit. This batch does not claim full-system unification or repository acceptance.


## Mộc unification batch: route DataHub search through Mộc Search

Code checkpoint: `bd64e2690b1d632a5aecf85aac73e82a03a6d9bf`.

Finding:
- `DataHub.search()` called `VDSearchEngine.search()` directly, even when production RAG had entered DataHub through `MocAI.invokeCapability('system:data-hub', ...)`.
- This meant the nested Search work was not represented by its own capability invocation in the request ledger.

Repair:
- `DataHub.search(query, options)` now prefers the request-scoped `options.mocServices.search` adapter and retains direct `VDSearchEngine` access only for standalone legacy consumers.
- RAG forwards its Request Context into the DataHub search call; the Mộc gateway attaches the request-scoped service adapters.
- The Mộc DataHub service adapter also injects the current Request Context for direct service consumers.
- Added adapter and RAG context-forwarding regression assertions; updated operational architecture documentation.

Files changed:
- `js/network/data-hub.js`
- `js/runtime/rag-engine.js`
- `js/ai/moc-master.js`
- `tests/data-hub-rag-search.test.mjs`
- `tests/rag-context-forwarding.test.mjs`
- `docs/operational-architecture.md`
- `docs/REVIEW_CHECKPOINT.md`

Validation:
- Pending CI on the resulting commit. Standalone DataHub compatibility is retained; no claim of full-system completion is made.


## Mộc unification batch: isolate the system allowlist regression fixture

Code checkpoint: `29fd3503aaaeef5aafbee4f7cf20909a7943303a`.

Finding:
- The system-module allowlist test registered a fixture under the production module ID `search` with an intentionally empty method list and left that global registration in place.
- After DataHub began delegating search through Mộc's Search capability, this test fixture could disable Search for subsequent tests in the same Node process.

Repair:
- Move the empty-allowlist test to a dedicated `moc-fixture-empty-allowlist` module ID.
- Preserve the assertion that a registered empty allowlist is authoritative, without mutating the production Search module.

Files changed:
- `tests/moc-orchestrator-contract.test.mjs`
- `docs/REVIEW_CHECKPOINT.md`

Validation:
- Pending runtime regression workflow on the resulting commit.


## Mộc unification batch: align output adapter regression contract

Code checkpoint: `75f7e5b5c6139d586c2855191a316056c2f91715`.

Finding:
- Runtime regression test 120 still asserted the old OutputAI argument shape containing only `requestContext` after Batch 1 correctly added `mocServices`.
- The failure was a stale source-contract assertion; browser E2E passed on the related code checkpoint.

Repair:
- Updated the assertion to require both the request context and request-scoped Mộc service adapter.
- No production behavior was changed in this test-only correction.

Files changed:
- `tests/moc-orchestrator-contract.test.mjs`
- `docs/REVIEW_CHECKPOINT.md`

Validation:
- Pending runtime CI. Data-map validation is separately sensitive to generated-manifest freshness and must be rerun after the manifest updater settles.


## Mộc unification batch: offline lifecycle as an owned system capability

Code checkpoint: `b8df4185820c358430f6dd67ba6e578186310058`.

Finding:
- The offline module was registered for lifecycle visibility but had no method allowlist.
- Settings and offline controls in `js/main.js` invoked download, cancellation, clear and storage-estimate functions directly, bypassing Mộc's system capability gateway.

Repair:
- Added an explicit allowlist to the registered `system:offline` module.
- Routed offline download, cancel, clear and storage-size UI actions through `MocAI.invokeCapability()` / `invokeCapabilitySync()`.
- Preserved the offline module's internal IndexedDB, Cache API and Service Worker responsibilities; these are execution details, not separate orchestrators.
- Added a regression contract test and updated operational architecture documentation.

Files changed:
- `js/main.js`
- `tests/moc-orchestrator-contract.test.mjs`
- `docs/operational-architecture.md`
- `docs/REVIEW_CHECKPOINT.md`

Validation:
- Pending runtime, browser and data validation on the resulting commit.


## Mộc unification batch: diagnostics entry point through Mộc

Code checkpoint: `85729874097d361f7cc03a87f0c50cd4446e6a4e`.

Finding:
- Diagnostics was registered in the Mộc lifecycle registry without an invocation allowlist, while the public `window.audit` entry point exposed `runFullDiagnosis` directly.

Repair:
- Added the `runFullDiagnosis` system capability allowlist.
- Routed `window.audit` through `MocAI.invokeCapability('system:diagnostics', ...)`.
- Kept diagnostics as a read-only observability module; it does not become another planner or dispatcher.
- Added a regression contract test and updated the operational architecture.

Files changed:
- `js/main.js`
- `tests/moc-orchestrator-contract.test.mjs`
- `docs/operational-architecture.md`
- `docs/REVIEW_CHECKPOINT.md`

Validation:
- Pending runtime, browser and data validation.


## Mộc unification batch: validate the production system-module registry

Code checkpoint: `20cecdb9ad15f9b24c3bb2ca764d242e831bb6a4`.

Finding:
- `MocAI.validate()` checked specialist capabilities and skill profiles but did not validate the system-module registry used to own DataHub, Search, Memory, RAG, Output, Offline, Router and diagnostics.
- A registered system module could therefore expose a missing method or broken dependency without being reported by the central validation result.

Repair:
- Added `MocAI.validateSystemModules()` to validate production module instances, allowlisted method implementations, dependency references and dependency cycles.
- Integrated the system-module report into `MocAI.validate()`.
- Excluded test-only fixture paths from production validation so regression fixtures cannot create false failures.
- Added a test that introduces an invalid production-like fixture, verifies detection, repairs it and confirms validation recovers.

Files changed:
- `js/ai/moc-master.js`
- `tests/moc-orchestrator-contract.test.mjs`
- `docs/operational-architecture.md`
- `docs/REVIEW_CHECKPOINT.md`

Validation:
- Pending runtime, browser and data validation.


## Mộc unification implementation — validation snapshot

Validated code and test checkpoints:

- Runtime: PASS — commit `4cc1e08ac7222052b79fa643563f78164de3c254`, 259 tests passed, 0 failed. [Workflow](https://github.com/thandanh83-sys/van_hien/actions/runs/48046989212)
- Browser E2E: PASS — commit `7f75492eea7cb063567db0ba7af7606c3e2a4662`. [Workflow](https://github.com/thandanh83-sys/van_hien/actions/runs/48046979019)
- Data validation: PASS — HEAD `35678f6605c693d63b836fc5295b6f1e687ae226`; detail, metadata, content, integrity, data-system map and repository file map checks passed. [Workflow](https://github.com/thandanh83-sys/van_hien/actions/runs/48047046286)
- GitHub Pages deployment: PASS — HEAD `35678f6605c693d63b836fc5295b6f1e687ae226`. [Workflow](https://github.com/thandanh83-sys/van_hien/actions/runs/48047045855)

Implementation batches recorded in this checkpoint:
1. Inject request-scoped Mộc service adapters into OutputAI/DialogueEngine so production dialogue memory uses the current Request Context.
2. Route DataHub search ranking through Mộc's Search capability adapter, including RAG request-context forwarding.
3. Isolate the system allowlist regression fixture from the production Search module and align the output adapter contract assertion.
4. Register Offline operations as an allowlisted Mộc system capability and route UI download/cancel/clear/storage actions through the gateway.
5. Register Diagnostics as an allowlisted Mộc system capability and route the public audit entry point through Mộc.
6. Extend Mộc validation to inspect production system-module allowlists, method implementations, dependency references and cycles.

Scope qualification:
- These batches unify and verify the inspected production paths; they do not establish that every one of the repository's 371 tracked files has been semantically reviewed.
- Full call-graph/import-graph closure, remaining legacy compatibility paths, model-runtime integration and end-to-end acceptance of all modules remain open work.
- Đợt 1, Đợt 2 and Đợt 3 are not marked accepted by this snapshot. Project-wide acceptance remains pending the full staged review and verification process.


## 2026-12-08 — Đợt 1 / Batch 1A: baseline repository và đồng bộ tài liệu kiến trúc

### Mốc kiểm tra
- Nhánh: `main`.
- HEAD trước batch: `f81ab38dc99dd5ec17709295ccbaf464f7c8198b`.
- Cây Git recursive không bị truncate; kiểm kê được 371 tệp đang được theo dõi.
- Phân bố theo phần mở rộng: 90 tệp JavaScript/MJS, 219 JSON, 18 Python, 10 YAML workflow, 11 Markdown; các nhóm còn lại gồm HTML, CSS, ảnh, font, PWA và cấu hình.
- Hai bản đồ đã tồn tại: `docs/repository-file-map.json` và `data/manifests/system-map.json`.

### Phát hiện và sửa
- `docs/operational-architecture.md` ghi Native Mộc Core xuất “five cooperating engines” nhưng ngay dưới đó liệt kê sáu engine: InputUnderstanding, LanguageEngine, EvidenceEngine, ReasoningEngine, SynthesisEngine và VerificationEngine.
- Đã sửa số lượng thành “six cooperating engines”, không thay đổi mã nguồn hoặc API.
- Commit sửa tài liệu: `747f48eba425657630b687d7ff467e4c6dd576ba`.

### Trạng thái kiểm thử và giới hạn
- Đây là sửa lỗi nhất quán tài liệu; chưa chạy runtime/browser test riêng cho batch tài liệu.
- GitHub Actions trước batch ghi nhận Validate Data và GitHub Pages Deploy thành công trên HEAD `f81ab38dc99dd5ec17709295ccbaf464f7c8198b`.
- Một lần Validate Data trên commit cha `1c92d6829b7cf5abadc46629aaeca6d5f86196c3` thất bại; commit tiếp theo `f81ab38dc99dd5ec17709295ccbaf464f7c8198b` đã có Validate Data thành công. Cần giữ lại lịch sử lỗi này, không xóa dấu vết.
- Chưa có bằng chứng trong batch này về việc đọc và kiểm toán ngữ nghĩa toàn bộ 371 tệp.
- Các phần còn mở: import/call graph đầy đủ; xác minh bypass production; kiểm thử Search/Hỏi Đạo trên hơn 200 tình huống; security và resilience; Browser E2E đầy đủ; kiểm định độc lập.
- Không đánh dấu Đợt 1 hoàn tất và không đánh dấu nghiệm thu.


## 2026-12-08 — Đợt 1 / Batch 1B: bộ hồi quy Search trên toàn bộ corpus

### Phạm vi và thay đổi
- Thêm `tests/search-regression-matrix.test.mjs`.
- Nạp dữ liệu kiểm thử trực tiếp từ bốn nguồn JSON production: `data/data-ly-thuyet.json`, `data/data-tac-gia.json`, `data/data-tac-pham.json`, `data/data-tu-dien-the-loai.json`.
- Corpus hiện tại có 218 bản ghi hợp lệ: 18 Triết Thuyết, 82 Kỳ Tài, 94 Tinh Hoa và 24 Thể Loại.
- Sinh 2 tình huống cho mỗi bản ghi: tìm tên chính xác có dấu và tìm tên không dấu. Tổng: 436 subtests.
- Mỗi tình huống yêu cầu kết quả chứa đúng ID của bản ghi được kỳ vọng. Không tạo hoặc sửa bản ghi dữ liệu.
- Commit mã kiểm thử: `e049ea027db2c29fe2872b06b32a45b82bba1ab0`.
- Manifest và repository map được workflow tự động cập nhật tại commit `a3a6245406015ebb9681f69eaeceadac3201ee08`.

### Bằng chứng kiểm thử
- Runtime workflow: PASS — run [48051842352](https://github.com/thandanh83-sys/van_hien/actions/runs/48051842352), trên commit `e049ea027db2c29fe2872b06b32a45b82bba1ab0`.
- Toàn bộ JavaScript regression suite: 696 tests passed, 0 failed, 0 cancelled, 0 skipped.
- Search matrix: 436/436 subtests passed.
- JavaScript syntax check, relative-import check, Python compile, native model path-safety tests, native CLI check và capability catalog validation đều thành công trong cùng runtime workflow.
- Data Validation: PASS — run [48051918016](https://github.com/thandanh83-sys/van_hien/actions/runs/48051918016), trên commit `a3a6245406015ebb9681f69eaeceadac3201ee08`.
- GitHub Pages deployment: PASS — run [48051918145](https://github.com/thandanh83-sys/van_hien/actions/runs/48051918145), trên cùng commit.

### Giới hạn còn lại
- 436 tình huống hiện xác minh tìm theo tên có dấu/không dấu trên toàn bộ corpus. Chúng chưa thay thế các ma trận riêng cho bí danh, tác giả, tác phẩm, thể loại, thời đại, nội dung, nhân vật, chủ đề, đa điều kiện, thiếu dữ kiện, sai chính tả, kết quả gần nhau và quy thuộc tranh luận.
- Chưa đánh giá precision/recall, ranking quality hoặc chất lượng câu trả lời Hỏi Đạo.
- Batch này không chứng minh toàn bộ 371 tệp đã được đọc và kiểm toán ngữ nghĩa.
- Đợt 1 vẫn đang tiếp tục; chưa đánh dấu hoàn thành hoặc nghiệm thu.


## 2026-12-08 — Đợt 1 / Batch 1C: kiểm kê nguồn tham khảo OpenMind và HybirdMoE

### Trạng thái repository nguồn
- `thandanh83-sys/OpenMind` truy cập được; nhánh `main`, HEAD `35c85d2f2cdd1280a471e1e8b97f92568ee66521`; cây recursive không bị truncate, có 10.817 file blobs.
- `thandanh83-sys/thunghiem`: GitHub API trả 404; chưa thể kiểm kê hoặc đối chiếu nội dung.
- `thandanh83-sys/HybirdMoE`: GitHub API trả 404. Tuy nhiên OpenMind có bản lưu trữ tại `integrations/HybirdMoE/` gồm 9.671 file blobs; không được đồng nhất bản lưu trữ này với repository nguồn đang truy cập trực tiếp.

### Phân loại OpenMind
- Tài liệu Single Intelligence Architecture xác định một lõi Mộc, capability là công cụ xác định, không phải AI/Agent độc lập. Đây là nguyên tắc kiến trúc tham khảo phù hợp với đích Văn Hiến.
- OpenMind canonical runtime yêu cầu Node/Python và checkpoint OM-0 cục bộ; README và tài liệu kiến trúc xác nhận checkpoint hiện chưa được huấn luyện/đánh giá đầy đủ. Không tích hợp runtime hoặc trọng số này vào website GitHub Pages.
- `library/agent_systems/local_assistant_loop/` là vòng hội thoại phụ thuộc model runtime và host adapters; component manifest ghi `enabled: false`, yêu cầu host wiring. Không nhập nó thành bộ điều phối thứ hai.
- `library/memory_systems/unified_memory/` là fact ledger thử nghiệm, append-only, có scope/provenance và retract/supersede; dùng Node crypto, VersionedStateStore và KnowledgeGraph. Không thêm thành Memory thứ hai. Chỉ xem xét các nguyên tắc provenance và cập nhật không phá hủy khi cải tiến Memory hiện hữu.
- `library/agent_systems/local_knowledge_agent/component.json` khai báo nguồn `thandanh83-sys/van_hien`, commit `20773fd140206d99466d43082165cb46a99cd0f6`, cùng các đường dẫn nguồn trong Văn Hiến. Vì vậy không sao chép module này như một năng lực độc lập. Các ý tưởng kiểm tra hash nguồn và căn chỉnh trích đoạn chính xác được giữ ở danh sách cần đối chiếu với Verification hiện hữu; chưa tích hợp.
- `ScopeRouter` và `SafetyInvariantChecker` là policy code tại host boundary. Chúng không tự cấp quyền danh tính hay thay thế allowlist production của Mộc; chưa có lý do để nhập nguyên module vào website tĩnh.

### Phân loại HybirdMoE được lưu trong OpenMind
- `integrations/HybirdMoE/OPENMIND_IMPORT_RECEIPT.md` ghi nguồn là `thandanh83-sys/HybirdMoE`, branch `main`, source commit `7c91fee030046775777c2fee35921b37e3aa68ef`; có 9.656 tracked source paths, 5 Git LFS objects và một submodule upstream được materialize.
- `SOURCE_README.md` mô tả hai checkpoint bên thứ ba (Qwen và DeepSeek), runtime GGUF/Python và SearXNG. Những thành phần này không phù hợp với quyết định production hiện tại: Native JavaScript Core, GitHub Pages, không bắt buộc GGUF/Wllama/Hugging Face hoặc model API.
- `OPENMIND_RESOURCE_DISPOSITION.md` yêu cầu giữ provenance/license, xem archive là research/reference, không tự động đưa vào runtime. Một số thư mục vendored có provenance riêng; ví dụ LangGraph được ghi là third-party source với license upstream.
- Quyết định batch: không chép nguyên archive, không nhập checkpoint, không kích hoạt framework/agent bên thứ ba. Chỉ xem xét ý tưởng có nguồn gốc rõ ràng, tương thích và có kiểm thử.

### Kết luận nguồn
- Chưa có bằng chứng để tuyên bố đã hợp nhất OpenMind hoặc HybirdMoE.
- Chưa thể đối chiếu thunghiem do 404.
- Không có module hoặc trọng số nào được tích hợp trong batch này; đây là kiểm kê và quyết định disposition để tránh trùng lặp, vi phạm provenance hoặc sai kiến trúc.
- Đợt 1 tiếp tục; chưa đánh dấu hoàn thành.


## 2026-12-08 — Đợt 2 / Batch 7: đồng bộ ngữ cảnh Mộc và chặn phản hồi tiếp nối sai trạng thái

### Thay đổi được chọn từ `th-nghi-m`
- `js/ai/capabilities/analysis.js`: loại mảng khỏi nhánh xử lý object tác phẩm; đầu vào mảng không còn bị coi nhầm là một tác phẩm.
- `js/ai/input-ai.js` và `js/ai/smart-input-parser.js`: chuyển `options`/Request Context vào `specialDetector`, để detector nhận đúng dịch vụ và ngữ cảnh do Mộc cấp.
- `js/ai/dialogue-engine.js`: không tạo câu hỏi tiếp nối sau lỗi, kết quả RAG rỗng, hủy truy vấn hoặc fallback kiểm chứng; ghi nhận khoảng trống tri thức cho trạng thái RAG rỗng/lỗi và tìm kiếm có kết quả không tìm thấy.
- Bổ sung regression assertions ngay trong `tests/moc-orchestrator-contract.test.mjs`; không thêm module hoặc API công khai.

### Bảo toàn
- Giữ Request Context, capability ledger, Search adapter theo request và các API hiện có của `van_hien`.
- Không chép các thay đổi làm mất phân loại ngoài phạm vi (lập trình/tài chính) hoặc ngoại lệ phân biệt cặp tác giả–tác phẩm trong `InputUnderstanding`.
- Chưa tích hợp AbortSignal toàn tuyến, tái cấu trúc CharacterCapability, thay đổi bootstrap/router, package/server hay các test suite mới; các phần đó cần được đối chiếu và kiểm thử riêng.

### Kiểm thử
- Runtime PASS: run `48061191988`, 698/698 kiểm thử JavaScript đạt trên commit `17fa1c5`.
- Browser E2E PASS: run `48061192051`; kiểm tra runtime và giao diện đạt.
- GitHub Pages Deploy PASS: runs `48061192069` (commit `17fa1c5`) và `48061255556` (commit cập nhật bản đồ `ee1dbce`).
- Validate Data run `48061192072` ban đầu thất bại do bản đồ file cũ trong lúc hai workflow chạy đồng thời. Auto Update Manifests run `48061192001` đã tạo lại `docs/repository-file-map.json`, kiểm tra `build_repository_map.py --strict --check` và `tools/validate_data.py` thành công; Validate Data chạy lại qua `workflow_run`, run `48061255727`, PASS trên commit `ee1dbce`.
- Chỉ đánh dấu batch hoàn tất sau khi đối chiếu kết quả CI trên cùng commit.


## 2026-12-08 — Đợt 2 / Batch 8: truyền tín hiệu hủy xuyên suốt Mộc → RAG → DataHub

### Thay đổi được chọn từ `th-nghi-m`
- `js/ai/moc-master.js`: gắn `AbortSignal` vào Request Context và capability invocation; ledger ghi trạng thái `cancelled`, giữ kết quả/lỗi theo request, và không lưu các nguồn lỗi/rỗng/hủy/fallback vào Memory.
- `js/runtime/rag-engine.js`: chuyển `signal` vào truy vấn Search và truy xuất chi tiết; giữ trạng thái hủy riêng, không biến hủy thành lỗi chung.
- `js/network/data-hub.js` và `js/ai/core.js`: chuyển tín hiệu hủy đến `getEntity`, `getDetail` và `resolveAndFetch`; không nuốt `AbortError`.
- Các capability Literature, Knowledge, History và Comparison truyền tín hiệu từ Request Context xuống tầng truy xuất.
- Thêm `tests/moc-ledger-and-cancellation.test.mjs` để kiểm tra ledger đồng bộ/bất đồng bộ, hủy truy vấn, Search adapter và chính sách Memory.

### Bảo toàn
- Không thay đổi chữ ký API công khai; các tham số `options` là tùy chọn và tương thích ngược.
- Giữ nguyên Search adapter theo Request Context và các kiểm tra tác quyền/dữ liệu hiện hành.
- Không nhập `server.js`, `package.json`, `bun.lock` hoặc thay đổi hạ tầng triển khai từ kho thử nghiệm.

### Kiểm thử
- Runtime PASS: run `48062729134`, 710/710 kiểm thử JavaScript đạt trên commit `99aebdd`.
- Browser E2E PASS: run `48062728989`; GitHub Pages Deploy PASS: run `48062728998`.
- Auto Update Manifests PASS: run `48062729034`; `build_repository_map.py --strict --check` và `tools/validate_data.py` đều hoàn tất, `Errors: 0 | Warnings: 0`. Dedicated Validate Data run `48062729145` bắt đầu trước khi bản đồ được tái tạo nên báo stale map; bản đồ đã được workflow tự động cập nhật sau đó.


### Batch 8 — Kết quả kiểm thử ban đầu và xử lý lỗi
- Runtime lần đầu: 707/710 đạt; 3 lỗi tập trung ở adapter Search cho lời gọi DataHub không truyền options, danh mục allowlist module Offline chưa có trong builtin registry, và một assertion kiểm thử cũ chưa cập nhật theo adapter Mộc.
- Browser E2E và GitHub Pages Deploy đạt. Validate Data ban đầu gặp bản đồ file cũ trong lúc workflow tự động tái tạo; Auto Update Manifests đã tạo lại bản đồ.
- Đang hợp nhất cách xử lý tương ứng từ `th-nghi-m`: tự thêm options cho DataHub Search/getEntity, hoàn thiện builtin system capability allowlists (bao gồm Offline), và đồng bộ assertion với DataHub adapter được Mộc cấp.


## 2026-12-08 — Đợt 2 / Batch 9: chuyển điều phối hệ thống và tìm kiếm giao diện về Mộc

### Thay đổi được chọn từ `th-nghi-m`
- `js/main.js`: đăng ký đầy đủ system modules với allowlist, dependency, phase và health check: Contemplative, Native Core, Application Index, Network, Search, UI Renderer, UI Router, UI Search, Offline, Diagnostics, System Footprint và Background Support.
- Chuyển `window.triggerSmartSearch` từ gọi trực tiếp `handleSmartSearch` sang `MocAI.invokeCapability('system:ui-search', ...)`; UI Search không còn tự đi đường riêng khỏi Mộc.
- `index.html`: đồng bộ bốn nhãn khởi tạo thành `Triết Thuyết`, `Kỳ Tài`, `Tinh Hoa`, `Thể Loại`, khớp với trạng thái do `main.js` cập nhật.

### Bảo toàn
- Giữ nguyên hàm, ID, API giao diện và logic điều hướng hiện có; chỉ bổ sung đăng ký/allowlist và đổi điểm gọi qua cổng Mộc.
- Không thay đổi dữ liệu, phân trang hoặc nội dung tác phẩm.

### Kiểm thử
- Runtime lần đầu: 708/710 đạt; 2 lỗi là assertion cũ đòi allowlist tĩnh `['runFullDiagnosis']` và danh sách Offline viết cứng, trong khi bootstrap mới lấy allowlist chuẩn từ `MocAI.getSystemCapabilityMethods(...)`. Đã cập nhật assertion tại commit `667f2ce`; chờ lượt kiểm thử sau sửa đổi.
- Browser E2E và Deploy đang/đã chạy theo commit Batch 9; chờ kết quả cuối cùng sau khi đồng bộ kiểm thử.


## 2026-12-08 — Đợt 2 / Batch 10: tăng độ chính xác tham chiếu và mở rộng kiểm định tìm kiếm/an toàn

### Thay đổi được chọn từ `th-nghi-m`
- `js/ai/input-understanding.js`: loại tên thực thể đã nhận diện khỏi chuỗi trước khi dò đại từ, tránh coi một phần tên riêng là đại từ; bổ sung nhận diện truy vấn ngoài phạm vi lập trình và tài chính, đồng thời chuẩn hóa văn bản trước phân loại.
- `js/main.js`: đồng bộ query version đăng ký Service Worker với `CACHE_VERSION` hiện hành `v1.5.8`.
- Thêm bộ kiểm thử 200+ kịch bản Tìm kiếm + Hỏi Đạo và bộ kiểm thử bảo mật/khả năng phục hồi/UI-PWA từ kho thử nghiệm. Giữ nguyên ma trận tìm kiếm 436 trường hợp hiện có; hai bộ kiểm thử đo các lớp hành vi khác nhau.

### Bảo toàn
- Giữ nguyên logic phân giải tác giả/tác phẩm, phân loại ý định hiện có và các ngoại lệ ngữ cảnh; chỉ bổ sung bước lọc tên thực thể trước dò đại từ.
- Giữ `sw.js` hiện tại của `van_hien` vì danh sách fallback của nó đầy đủ hơn bản thử nghiệm; chỉ sửa query version để đồng bộ cache.

### Kiểm thử
- Đang chờ Runtime, Browser E2E, Validate Data và GitHub Pages Deploy trên commit Batch 10.


### Batch 10 — Kết quả kiểm thử ban đầu và nguyên nhân
- Runtime tìm thấy các điểm cần sửa trước nghiệm thu: 11 kịch bản Tìm kiếm/Hỏi Đạo chưa đạt (chủ yếu là tra cứu nhân vật qua nội dung chi tiết và ngữ cảnh tham chiếu), kiểm tra đầu vào rỗng của NativeMocCore còn lỗi, danh sách fallback Service Worker có một đường dẫn trùng, và bốn test còn ghim query version cũ `1.5.7` trong khi `sw.js` dùng `v1.5.8`.
- Các điểm này được xử lý ở Batch 11: bổ sung dò nhân vật trong nội dung tác phẩm theo ID dữ liệu hiện hữu; kiểm tra `safeQuestion` tại ranh giới NativeMocCore; bỏ mục fallback trùng; đồng bộ các assertion cache version.


## 2026-12-08 — Đợt 2 / Batch 11: hoàn thiện tra cứu nhân vật và độ bền đầu vào

### Thay đổi được chọn từ `th-nghi-m`
- `js/ai/capabilities/character.js`: bổ sung danh mục tác phẩm gợi ý theo nhân vật và dò trong hồ sơ chi tiết tác phẩm khi tiêu đề/tóm tắt không nhắc tên nhân vật; truyền `AbortSignal` khi lấy chi tiết.
- `js/runtime/moc-core.js`: chuẩn hóa đầu vào không phải chuỗi thành `safeQuestion`, không đọc `reference` từ kết quả phân tích chưa hợp lệ; chỉ tái sử dụng `inputUnderstanding` khi khớp đúng câu hỏi hiện tại.
- `sw.js`: loại mục `./js/ai/capabilities/index.js` bị lặp trong `FALLBACK_ASSETS`.
- Đồng bộ bốn test cache-version với `CACHE_VERSION` `v1.5.8`.

### Bảo toàn
- Các ID tác phẩm trong `CHARACTER_WORK_HINTS` chỉ trỏ tới bản ghi hiện có; không tạo dữ liệu nhân vật/tác phẩm mới.
- Giữ nguyên danh sách fallback còn lại và các kiểm tra nguồn/tác quyền.

### Kiểm thử
- Runtime: 715 tests, 713 đạt, 2 lỗi. Bộ 200+ Tìm kiếm/Hỏi Đạo còn 4 kịch bản con chưa đạt; UI/PWA contract phát hiện thiếu hai module AI legacy trong fallback cache. Các test cache-version và NativeMocCore input guard đã đạt.
- Batch 12 xử lý hai nguyên nhân còn lại: khôi phục guard nhận diện thực thể/ngoại lệ tác giả–tác phẩm đã có trong nhánh thử nghiệm và bổ sung đủ module AI vào fallback cache.


## 2026-12-08 — Đợt 2 / Batch 12: khôi phục guard thực thể và đồng bộ fallback cache

### Thay đổi được chọn từ `th-nghi-m`
- `js/ai/input-understanding.js`: đồng bộ đầy đủ EntityExtractorStage và AmbiguityDetector với bản thử nghiệm: xác minh tên thực thể một từ khi câu gốc có dấu, giữ ngoại lệ cặp tác giả–tác phẩm của cùng một thực thể, chuẩn hóa thể loại trước khi so khớp; vẫn giữ bước loại tên thực thể trước dò đại từ và phân loại ngoài phạm vi đã tích hợp.
- `sw.js`: thêm `moc-hybrid.js` và `moc-style.js` vào fallback list vì cả hai vẫn được khai báo trong static-assets manifest; giữ các module hiện hành và không đưa lại mục trùng.

### Bảo toàn
- Không thay đổi dữ liệu hoặc tạo alias tác giả/tác phẩm mới.
- Không thay đổi cache version `v1.5.8`; query version trong `main.js` và các test đã được đồng bộ ở Batch 10/11.

### Kiểm thử
- Runtime: 715 tests, 714 đạt, 1 test-level failure gồm đúng 2 kịch bản con; cả hai là truy vấn tóm tắt `Tắt đèn` có dấu/không dấu. Browser E2E PASS (`48064981788`); GitHub Pages Deploy PASS (`48064981766`).
- Auto Update Manifests PASS (`48064982159`): tái tạo `docs/repository-file-map.json`, `build_repository_map.py --strict --check` đạt và `tools/validate_data.py` báo `Errors: 0 | Warnings: 0`. Dedicated Validate Data job (`48064981947`) chạy trước khi map mới được tạo nên báo stale map; kiểm định dữ liệu sau khi tái tạo đã đạt trong Auto Update workflow.


## 2026-12-08 — Đợt 2 / Batch 13: bảo toàn cụm từ lặp có nghĩa

### Thay đổi được chọn từ `th-nghi-m`
- `js/ai/language-adaptation.js`: không gộp từ `tắt` thứ hai trong cụm `tóm tắt Tắt đèn`; đây là ranh giới giữa động từ yêu cầu và tên tác phẩm, không phải lỗi lặp từ.

### Bảo toàn
- Giữ nguyên các quy tắc loại lặp từ khác; chỉ bảo vệ đúng mẫu chồng lấn `tóm tắt Tắt ...`.
- `docs/operational-architecture.md` đã được đối chiếu và hiện mô tả đúng Search adapter theo Request Context, Diagnostics/Offline, Memory adapter trong OutputAI và kiểm định system modules; không cần ghi đè tài liệu.
- Không thay đổi Search ranking, dữ liệu tác phẩm hoặc quy tắc tác quyền.

### Kiểm thử
- Runtime PASS: run `48065553821`, 715/715 kiểm thử JavaScript đạt.
- Browser E2E PASS: run `48065553889`; GitHub Pages Deploy PASS: run `48065553989`.
- Auto Update Manifests PASS: run `48065553992`; `build_repository_map.py --strict --check` và `tools/validate_data.py` đạt, `Errors: 0 | Warnings: 0`. Dedicated Validate Data run `48065553848` cũng báo 0 lỗi dữ liệu nhưng thất bại ở bước strict check vì file map cũ trước khi Auto Update chạy; map đã được tạo lại và kiểm tra strict thành công trong Auto Update workflow.


## Tổng kết tích hợp từ `th-nghi-m` vào `van_hien`

### Đã tích hợp
- Mộc Request Context, execution ledger, chống gọi trùng và truyền `AbortSignal` xuyên Mộc → RAG → DataHub → các capability.
- System capability allowlists, dependency/health checks; đăng ký Diagnostics, Offline, Network, Search, UI Renderer, UI Router, UI Search, Application Index, Contemplative, System Footprint và Background Support dưới cổng Mộc.
- Chuyển tìm kiếm giao diện và các luồng Offline/Diagnostics qua `MocAI.invokeCapability()`.
- Cải thiện phân giải thực thể, cặp tác giả–tác phẩm, truy vấn ngoài phạm vi, tra cứu nhân vật trong hồ sơ tác phẩm và giữ nguyên cụm từ `tóm tắt Tắt đèn`.
- Đồng bộ nhãn trạng thái ban đầu trên `index.html`; đồng bộ Service Worker query version; sửa fallback asset trùng và bổ sung asset bị thiếu.
- Bổ sung bộ kiểm thử ledger/cancellation, 200+ kịch bản Tìm kiếm + Hỏi Đạo và security/resilience/UI-PWA; giữ nguyên ma trận tìm kiếm 436 trường hợp đang có.

### Chủ động không nhập
- Không nhập `server.js`, `package.json`, `bun.lock` hoặc yêu cầu chạy Express/Bun làm backend bắt buộc; `van_hien` tiếp tục là ứng dụng Native JavaScript tĩnh trên GitHub Pages.
- Không nhập phiên bản `tools/build_repository_map.py` của kho thử nghiệm vì quy tắc loại trừ file phụ thuộc/build chưa tốt bằng bản production.
- Không nhập thay đổi `poetics.js` phụ thuộc `dictionaryDB` trong `mocServices` khi chưa có adapter Mộc tương ứng.
- Giữ guard chuẩn hóa còn lại của `van_hien`; chỉ lấy phần sửa lỗi chồng lấn có kiểm chứng, không thay toàn bộ file theo kho thử nghiệm.

### Phạm vi bảo toàn
- Không sửa dữ liệu tác phẩm/tác giả, không thêm ID hoặc alias dữ liệu, không đổi schema dữ liệu.
- Không đổi API công khai, ID giao diện, cấu trúc tương thích; không đổi tên/xóa/di chuyển file.
- Tất cả thay đổi được commit trực tiếp trên `main`; không tạo Pull Request.


## Live baseline refreshed — 2026-12-08

Repository state was re-read from GitHub before resuming the audit.

- Live branch: `main`
- Source baseline HEAD: `893907eb98d28cdec5d3459ee03b77676a99b707`
- Recursive Git tree: **402 entries, 375 blobs, 27 trees, `truncated=false`**.
- This is a newer inventory than the historical 391-entry inventory recorded above. The older count remains valid for its stated historical checkpoint; it is not the live tree count.
- The latest HEAD commit is an automated Mộc capability/repository-manifest update. Its observed diff updates `data/manifests/system-map.json`; it is not a full source-code audit or a repair batch.
- Latest Data validation on HEAD `893907e`: **success** — run 48066086526.
- Latest GitHub Pages deploy on HEAD `893907e`: **success** — run 48066086688.
- GitHub Pages build/deployment on HEAD `893907e`: **success** — run 48066067362.
- Runtime validation and Browser E2E both passed on source-code commit `95fb458435856cfda59430b05a28ab3f65a1c727` — runtime run 48066013822; Browser E2E run 48066014036. HEAD `893907e` is a subsequent generated-manifest-only commit; runtime was not re-triggered by that docs/data-manifest-only change.
- An earlier Data validation run on `95fb458` failed (run 48066013928); the subsequent validation on HEAD `893907e` passed. Preserve the failed run in the audit history rather than hiding it.
- `package.json` is not present at repository root. The runtime workflow installs/uses Node directly; do not assume npm scripts exist.
- Current source layout uses `js/ai/moc-master.js` and `js/runtime/moc-core.js`; older references to `runtime/assistant.mjs`, root `main.js`, or `js/ai/master.js` must be treated as historical paths unless a current tree entry confirms them.

### Next mandatory work — do not skip

1. Resume Đợt 1 from the unchecked repository-wide audit categories; the 402-entry tree inventory is not semantic review.
2. Review remaining JavaScript and runtime modules, then Python tools, all workflows, service worker/offline behavior, HTML/CSS/assets and user-facing content.
3. Audit every JSON data file and its index/detail/manifest relationships, source provenance and verification status; do not rewrite content merely to satisfy a structural validator.
4. For every confirmed defect, add a focused regression test, make a small direct-to-main commit, and verify the applicable workflow before proceeding.
5. Do not open Đợt 2's acceptance gate until Đợt 1 passes; do not begin Đợt 3 until Đợt 2 passes. Do not claim full acceptance from deployment success alone.


## Corrective batch — repository-map validation race

Live finding on 2026-12-08:

- The checkpoint documentation commit `75d411e49176a76eff4339fd618e0c7234954ab3` triggered `Validate Data` run **48091253933**, which failed only at `python tools/build_repository_map.py --check --strict`: `docs/repository-file-map.json is missing or stale`.
- The concurrent `Auto Update Manifests` workflow regenerated the repository file map and committed it as `d9464e6b2fb19085035169ed3659417b4ccb8a09`; the generated-map diff was limited to `docs/repository-file-map.json`.
- The subsequent `Validate Data` run **48091345975** on that generated-map commit passed all steps, including strict repository map validation. This confirms a workflow-order race rather than a data-integrity failure.
- The latest branch baseline before the corrective workflow change was `d9464e6b2fb19085035169ed3659417b4ccb8a09`.

Repair in this batch:

- Keep the strict repository-map check for `workflow_run` (after successful Auto Update Manifests), manual dispatch, and pull requests.
- Skip only that generated-file check on the initial `push` event, while all structural, metadata, content, data-integrity and system-map checks continue to run. The post-manifest `workflow_run` performs the strict map check against the refreshed `main`.
- Add a regression test to ensure the post-generation check cannot be accidentally moved back into the racing push path.

Acceptance note: the source audit remains incremental. This fix removes a confirmed CI race; it does not by itself close Đợt 1, Đợt 2 or Đợt 3.


## Corrective batch — independent bibliographic verification in recommendations

Finding:

- `js/ai/work-policy.js` documented that authorship status is not a substitute for bibliographic verification, but `getRecommendationWorks()` only checked `authorshipStatus`.
- Therefore, a future or imported record could carry `authorshipStatus: verified` while explicitly carrying `verificationStatus: needs-source` or `source-listed-unreviewed`, and still pass into recommendation flows as an established work.
- Current catalogue inspection found 94 works: 90 legacy records without an explicit verificationStatus, three disputed-attribution records without an explicit verificationStatus, and one `needs-source` record that is already blocked by unverified authorship. The repair preserves these legacy and disputed cases while enforcing any explicit bibliographic status.

Repair:

- Recommendation policy now treats explicit bibliographic verification as an independent gate.
- Only explicit `verificationStatus: verified` passes that gate; explicit `needs-source`, `source-listed-unreviewed`, and unknown values fail closed.
- Records without the field remain eligible for backward compatibility; disputed attributions remain discoverable only with their existing qualified attribution label.
- Added regression coverage for verified authorship with pending bibliography, disputed authorship with an unreviewed source, unknown states, fully verified states, and legacy records.

This batch changes recommendation eligibility only; it does not rewrite catalogue content or convert missing source status into verified data.


## Validation evidence — repository-map race and recommendation-policy corrections

Source code and CI evidence after the two corrective batches:

- `12ec355118d02f7388b206a5004f92bc153d76c1`: workflow ordering repair, regression test, and checkpoint update. Runtime, push-triggered Data validation and Pages deployment passed. Runs: runtime **48094468621**, Data **48094468513**, Deploy **48094468691**. Auto Update Manifests **48094468661** completed successfully; strict post-manifest Data validation **48094557455** and Pages workflow-run deployment **48094557362** also passed. Pages build **48094527843** passed on the generated-map commit.
- `5629a92ae38c1e01fcd29d2fe12ba47ae9f2b47e` and corrected follow-up `9cf295cba2a37d4b7e0c2339d3a4d7b03c9115a6`: added the independent bibliographic-verification gate and corrected the regression fixture. The final runtime workflow **48095279230** passed **717/717 JavaScript tests**, with 0 failures, 0 cancellations and 0 skipped; Search regression matrix included **436/436** matching cases. Native Python path-safety suite passed **14 tests**.
- Browser E2E **48095279253** passed on `9cf295c`; Data validation **48095279200** passed; Auto Update Manifests **48095279300** passed; the subsequent strict post-manifest Data validation **48095369601**, deploy **48095369591**, and GitHub Pages build/deployment **48095336939** passed on generated-map commit `bd594c26902038e90ce396b19b4505d8c7360207`.

These checks validate the specific code and workflow checkpoints listed above. They do not constitute a complete semantic review of all tracked files or acceptance of all three project phases.

### Additional recommendation-policy hardening — implemented

- `js/ai/work-policy.js` now distinguishes an absent legacy status field from an explicitly supplied malformed value.
- Explicit blank, null, non-string or unknown authorship/bibliographic status values fail closed. Only missing fields receive legacy compatibility handling.
- `tests/work-policy.test.mjs` covers pending sources, unreviewed sources, unknown values, blank values, null values, verified records and legacy records.
- Final code checkpoint for this change: `12ee157e27f6f5b3736f610aa333826196094daa`.
- Runtime: **717/717 JavaScript tests passed**, 0 failures, 0 cancelled, 0 skipped — run **48095753918**.
- Data validation: **success** — run **48095753703**.
- Manifest generation: **success** — run **48095754041**.
- Direct GitHub Pages deploy: **success** — run **48095753857**.
- Post-manifest strict Data validation on generated-map commit `a84462968a1f16e1ac2e757baf04d66e6fb4c219`: **success** — run **48095864515**.
- Post-manifest GitHub Pages deploy: **success** — run **48095864562**.
- Pages build/deployment on `a844629`: **success** — run **48095828389**.
- Browser E2E on `12ee157`: **success** — run **48095753659**. The smoke report confirmed the grounded RAG source (`moc-native-grounded`), retrieval → reasoning → validation stages, a successful follow-up memory turn, five rendered cards and no unresolved repository-path references.

## Current acceptance gate — 2026-12-08

| Phase | Current result | Acceptance decision |
|---|---|---|
| 1. Complete source, architecture and data audit | Targeted defects repaired; full review of all 375 tracked files not completed | **Not accepted** |
| 2. Integration and testing | 717 JavaScript tests, data validation, manifest checks and the prior source-checkpoint Browser E2E passed; latest Browser E2E still pending | **Not accepted as a whole** |
| 3. Final validation and acceptance | Latest Pages deployment/build passed; semantic, security, offline and repository-wide acceptance still incomplete | **Not accepted** |

The latest Git tree remains 402 entries / 375 blobs / 27 trees, `truncated=false`. The review checkpoint contains historical duplicated checklist entries; it must not be interpreted as a count of distinct unresolved defects. Remaining categories still include complete semantic review of JavaScript/JSON/Python/workflows/UI/offline paths, a full production call-graph audit, and independent content/provenance verification.

Do not describe the project as fully repaired or accepted until each phase's complete exit criteria have been met and recorded.


### E2E final status update

- Browser E2E run **48095753659** completed successfully on code commit `12ee157e27f6f5b3736f610aa333826196094daa`.
- The latest manifest-generated tree `57e26f56ab01e40df6f13dd6ac8ae51be6ad52b6` contains only the regenerated `docs/repository-file-map.json` relative to the preceding checkpoint commit.
- Data validation after map generation: **success** — run **48096503161**.
- GitHub Pages deploy after map generation: **success** — run **48096503191**.
- GitHub Pages build for the generated-map commit was still in progress at the instant of this checkpoint update; the earlier Pages build on source commit `deb205b` passed as run **48096410158**.


## Đợt 1 — Batch: đồng nhất chính sách tác quyền và nguồn trong DataHub

### Phát hiện
- Chính sách `isRecommendationWork` trước đây chỉ được thực thi ở luồng gợi ý ngẫu nhiên của giao diện.
- Các API DataHub dùng cho gợi ý theo cảm xúc, thẻ, thể loại và một số quan hệ tác giả/tác phẩm vẫn kiểm tra riêng lẻ, nên bản ghi có `verificationStatus: needs-source` hoặc `source-listed-unreviewed` nhưng tác quyền ghi `verified` có thể lọt vào một số kết quả gợi ý.
- Đây là lỗi nhất quán có thể tái hiện bằng fixture; không cần sửa dữ liệu production hoặc tạo ID dữ liệu mới.

### Sửa chữa
- Tách `isRecommendationWork(work)` thành hàm chính sách dùng chung trong `js/ai/work-policy.js`; `getRecommendationWorks()` sử dụng cùng hàm.
- DataHub áp dụng chính sách cho gợi ý theo cảm xúc, thẻ, thể loại và quan hệ tác giả–tác phẩm.
- Quan hệ tác giả–tác phẩm tiếp tục loại trừ quy thuộc `disputed` và `unverified`; tác phẩm `disputed` vẫn có thể xuất hiện ở các kết quả khám phá không khẳng định quan hệ tác giả, theo đúng nguyên tắc gắn nhãn.
- Quan hệ và gợi ý giữ tương thích với hồ sơ cũ thực sự không có `verificationStatus`; các trạng thái explicit nhưng chưa xác minh hoặc không hợp lệ bị loại khỏi kết quả trình bày như tác phẩm đã xác lập.
- Không thay đổi schema, ID, dữ liệu production hay API công khai.

### Kiểm thử
- Bổ sung fixture riêng cho: `verified`, `disputed`, `needs-source`, `source-listed-unreviewed` và hồ sơ legacy không có trạng thái thư mục.
- Test kiểm tra các luồng mood/tag/genre, liên kết tác giả và tác phẩm liên quan.
- Chờ Runtime, Data Validation, Browser E2E, manifest generation và Pages sau commit; chỉ kết luận batch đạt sau khi có run kết thúc.


## Đợt 1 — Batch: áp dụng chính sách nguồn thư mục thống nhất qua capability và giao diện

### Phạm vi
- Tiếp tục từ lỗi eligibility đã sửa ở DataHub; đối chiếu các đường dẫn vẫn đọc danh mục tác phẩm trực tiếp bên ngoài DataHub.
- Giữ hai trục độc lập: trạng thái quy thuộc tác giả và trạng thái kiểm chứng thư mục. `disputed` vẫn có thể khám phá với cảnh báo; `needs-source`, `source-listed-unreviewed` và trạng thái explicit không hợp lệ không được dùng như tác phẩm đã xác lập.

### Thay đổi
- `js/ai/capabilities/literature.js`: gợi ý tác phẩm đọc lấy danh sách qua DataHub và dùng `isRecommendationWork`.
- `js/ai/capabilities/character.js`: tra cứu nhân vật ở metadata và hồ sơ chi tiết áp dụng chung eligibility; tiếp tục loại bản ghi nhóm/tuyển tập.
- `js/ai/capabilities/history.js`: lọc tác phẩm theo thời kỳ và quan hệ tác giả bằng chính sách chung; tách ghi chú quy thuộc tranh luận khỏi ghi chú nguồn thư mục chưa đạt; lịch sử một bản ghi thiếu nguồn không được trình bày như dữ kiện đã xác nhận.
- `js/ai/capabilities/knowledge.js`: gợi ý quan hệ kiểm tra cả bản ghi gốc lẫn bản ghi liên quan; lấy danh sách qua DataHub; lọc tác phẩm liên quan từ danh mục thể loại.
- `js/ai/capabilities/comparison.js`: thống kê điểm chung chỉ tính bản ghi qua eligibility chung.
- `js/render.js`: thẻ tác phẩm trong hồ sơ tác giả không tạo liên kết xác nhận đối với bản ghi thiếu nguồn/chưa rà soát; trạng thái được trình bày riêng với quy thuộc tranh luận.
- Bổ sung hồi quy Literature, Character, History, Knowledge, Comparison và hợp đồng UI trong các test hiện có; không tạo ID hay thay dữ liệu sản phẩm.

### Kiểm thử
- Batch đang chờ các workflow Runtime, Data Validation, Browser E2E, Manifest và Pages trên commit tương ứng. Không đánh dấu đạt trước khi các lượt này kết thúc.


### Lượt Runtime đầu của Batch capability — lỗi test được giữ lại và sửa

- Runtime run **48101894510** trên commit `2c89f626de206e9b7ec8da010e3eef37f06ed9f1`: **722/723** test đạt, 1 thất bại ở assertion mới của Comparison.
- Nội dung thực tế của `findCommonThread` có tên tác giả trong thẻ `<b>…</b>`, đúng quy ước Output hiện hữu; test mới lại so khớp chuỗi chưa có markup. Ba test mới còn lại (Literature, Character, Knowledge) đều đạt trong lượt này.
- Sửa assertion để kiểm tra đúng hợp đồng hiển thị hiện hành; không thay đổi logic Comparison hoặc markup production.
- Data Validation **48101894518**, Auto Update Manifests **48101894460**, Pages deploy **48101894315**, Data post-manifest **48101981017**, Pages deploy post-manifest **48101981134** đều thành công. Browser E2E **48101894529** vẫn chạy ở lần đối chiếu này.

## Đợt 1 — Batch: harden DataHub field projection against prototype-sensitive keys

### Phạm vi đã đọc
- `js/network/data-hub.js`: SourceManager, DataHub metadata/detail/entity access, graph relations and search hydration.
- `tests/data-hub-rag-search.test.mjs`: DataHub retrieval, request-scoped Search adapter, authorship/provenance policy and regression fixtures.
- `js/ai/moc-master.js`, `js/runtime/moc-core.js`, `js/runtime/rag-engine.js`, `js/ai/capabilities/index.js`, `js/ai/output-ai.js`: targeted orchestration, retrieval, capability and output-contract review.
- Current parent tree: 375 tracked blobs, 27 trees, recursive tree not truncated.

### Phát hiện
- `DataHub.getEntity(id, fields)` projected caller-selected field names into a normal object using direct assignment.
- A metadata record containing an own JSON `__proto__` key could change the prototype of the returned result object when that field was requested. `constructor` and `prototype` are also blocked as prototype-sensitive projection names.
- This was a local result-object prototype mutation, not evidence of global `Object.prototype` pollution. The fix is deliberately narrow and does not alter stored source records or public method signatures.

### Sửa chữa
- `js/network/data-hub.js`: ignore `__proto__`, `prototype` and `constructor` when projecting requested entity fields.
- `tests/data-hub-rag-search.test.mjs`: add a JSON-parsed malicious metadata fixture and assert the returned object's prototype remains `Object.prototype`, blocked fields are not copied, and `Object.prototype` remains unchanged.
- No production data, IDs, schemas, APIs or file paths changed.

### Kiểm thử
- Regression test added; workflow execution is required before this batch can be marked passed.
- Full source-file audit and three-phase acceptance remain incomplete.

## Đợt 1 — Batch: không khẳng định quan hệ đơn tác giả với tác phẩm vô danh/đồng tác giả

### Phát hiện
- `DataHub.isAuthorLinkEligibleWork()` chỉ loại trạng thái `disputed` và `unverified`.
- Trạng thái `anonymous` và `co-authored` vẫn được phép đưa vào khám phá theo chính sách, nhưng không đủ để tạo cạnh `written_by` hoặc `wrote` như một quan hệ đơn tác giả.
- Nếu một bản ghi thuộc hai trạng thái này có trường `author` trùng tên tác giả, DataHub có thể tạo cạnh quy thuộc đơn tác giả không phù hợp với trạng thái đã khai báo.

### Sửa chữa
- Chỉ cho phép quan hệ tác giả–tác phẩm đơn tác giả khi trạng thái là `verified` hoặc trường trạng thái hoàn toàn vắng mặt ở hồ sơ legacy.
- Giữ các tác phẩm `anonymous` và `co-authored` trong các luồng khám phá/gợi ý được chính sách thư mục cho phép; chỉ chặn quan hệ quy thuộc đơn tác giả.
- Bổ sung hồi quy cho cạnh từ hồ sơ tác phẩm và danh sách tác phẩm của hồ sơ tác giả.
- Không sửa dữ liệu nguồn, không đổi API, ID hoặc schema.

### Kiểm thử
- Thêm fixture `anonymous` và `co-authored` vào `tests/data-hub-rag-search.test.mjs`.
- Chờ Runtime, Data Validation, Browser E2E, manifest và Pages trên commit này; chưa đánh dấu batch đạt trước khi workflow kết thúc.

### Điều chỉnh assertion sau lượt Runtime đầu

- Runtime run **48112092553** trên code commit `ac9c89a3d88360d0408f64c1ce9f9af7d8915b1b`: **723/724** đạt; test duy nhất thất bại là `DataHub recommendation and relationship reads share authorship and bibliographic verification policy`.
- Nguyên nhân: assertion `expectedDiscoverable` và danh sách `relatedWorks` chưa tính hai trạng thái `anonymous` và `co-authored` dù chủ ý của thay đổi là tiếp tục cho phép chúng trong luồng khám phá. Kiểm tra quan hệ đơn tác giả mới là phần phải loại trừ.
- Sửa test fixture để giữ hai bản ghi trong mood/tag/genre và related-work discovery, đồng thời vẫn xác nhận chúng không sinh cạnh đơn tác giả.
- Không thay đổi logic production vì log xác nhận sai lệch nằm ở expected test data, không phải hành vi của DataHub.
- Cần chạy lại toàn bộ Runtime và E2E trên commit sửa assertion trước khi đánh dấu batch đạt.

### Kết quả cuối của batch quan hệ tác giả — đã vượt kiểm thử mục tiêu

- Assertion được sửa trên commit kiểm thử `7414798a6ff8bbb3e74ca8f72b0e249723febb11`; không thay đổi logic production so với commit `ac9c89a3d88360d0408f64c1ce9f9af7d8915b1b`.
- Runtime run **48112409776**: **724/724** JavaScript tests passed; 0 fail, 0 cancelled, 0 skipped.
- Data Validation trên commit sửa assertion: run **48112409603** — success.
- Browser E2E: run **48112092648** trên code production tương ứng — success. Báo cáo runtime ghi nhận 11 năng lực hợp lệ, 21/21 system module ready, 94 tác phẩm, 82 tác giả, 218 indexed records, 375 file footprint, 765 reference edges, 0 unresolved static references và 2 optional workflow references; RAG đi qua retrieval → reasoning → validation, memory follow-up trả lời thành công và UI hiển thị 5 thẻ.
- Auto Update Manifests: run **48112409765** — success.
- Data Validation sau manifest trên generated-map commit `8061db40aecc59bbd056f20f77c2cd56d2008258`: run **48112494606** — success.
- GitHub Pages deploy trên generated-map commit: run **48112494737** — success.
- Pages build/deployment trên generated-map commit: run **48112465964** — success.
- Runtime failure ban đầu run **48112092553** (723/724) được giữ lại như lịch sử kiểm thử; lỗi assertion đã được sửa và lượt Runtime kế tiếp trên commit 7414798 đạt 724/724.
- Batch quan hệ tác giả và prototype-sensitive field projection: **đạt kiểm thử mục tiêu**. Đây không phải nghiệm thu toàn bộ Đợt 1 hoặc toàn dự án.

## Đợt 1 — Batch: thống nhất chính sách quy thuộc tác giả xuyên suốt Mộc và DataHub

### Phạm vi
- Đối chiếu `work-policy.js`, DataHub, Native Mộc Core, History, Comparison, Knowledge, Literature, Semantics, Fortune, OutputAI, related-work UI và bộ sinh `system-map.json`.
- Phân biệt rõ trạng thái thư mục của tác phẩm với trạng thái quy thuộc tác giả.
- Giữ tương thích hồ sơ cũ không có trường trạng thái; tuy nhiên hồ sơ cũ không được mô tả như đã xác minh.

### Phát hiện
- Một số module chỉ loại `unverified` và `disputed`; vì vậy `anonymous`, `co-authored`, trạng thái lạ và hồ sơ legacy có thể tham gia vào suy luận "cùng tác giả".
- Native Mộc Core cũng xem mọi tên tác giả không thuộc hai trạng thái bị loại là đã xác nhận.
- `build_data_map.py` tạo cạnh `authored-by` cho bản ghi `disputed`, `anonymous`, `co-authored` và hồ sơ thiếu trạng thái.
- Một số phần giao diện/năng lực hiển thị tên tác giả thô khi trạng thái không phải `unverified` hoặc `disputed`.

### Sửa chữa triển khai trong batch
- `work-policy.js`: thêm hai hợp đồng riêng:
  - `isVerifiedSingleAuthorAttribution()`: chỉ true khi trường trạng thái được khai báo tường minh là `verified`.
  - `isSingleAuthorAttributionEligible()`: cho phép `verified` và hồ sơ legacy thật sự thiếu trường trạng thái để bảo toàn tương thích link; loại mọi trạng thái explicit khác.
- `DataHub`: dùng helper chung thay cho danh sách trạng thái tự viết; giữ anonymous/co-authored trong khám phá nhưng không tạo cạnh tác giả đơn.
- `Native Mộc Core`: giữ dấu hiệu trạng thái có/không có trong hồ sơ chuẩn hóa; chỉ suy ra tác giả chung khi tất cả bản ghi đều có quy thuộc đơn tác giả `verified`; mô tả rõ trạng thái chưa xác nhận.
- `History`, `Comparison`, `Knowledge`: chỉ thống kê hoặc diễn giải quan hệ cùng tác giả từ hồ sơ `verified`; các trạng thái còn lại được giữ nguyên, không bị loại khỏi khám phá khi chính sách cho phép.
- `Semantics`, `Literature`, `Fortune`, `OutputAI`, `render.js`: dùng một formatter chung để không hiển thị tên tác giả legacy/anonymous/co-authored/unknown như một khẳng định đã xác minh.
- `tools/build_data_map.py`: chỉ sinh cạnh cá nhân `authored-by` khi `authorshipStatus` là `verified` tường minh; các trường hợp còn lại được ghi nhận là không tạo cạnh quy thuộc đã xác nhận.
- Bổ sung hồi quy cho helper chính sách, History và Native Mộc. Không sửa dữ liệu nguồn, ID, schema hay chữ ký API công khai.

### Trạng thái kiểm thử
- Các sửa chữa và test mới đã được ghi; cần Runtime, Data Validation, Auto Update Manifests (bao gồm sinh lại system-map), Browser E2E và Pages trên commit mới.
- Nếu build map hoặc test chỉ ra lỗi, phải sửa nguyên nhân trước khi đánh dấu batch đạt.
- Việc rà soát toàn bộ 375 tệp và nghiệm thu ba đợt vẫn chưa hoàn tất.

### Sửa hồi quy theo kết quả Runtime đầu của batch quy thuộc

- Runtime run `48115081502` trên commit `a564164dd5aea0fdb0b6de374c075288c4d36372`: **717/727** đạt; log xác định 10 lỗi liên quan đến hợp đồng lời dẫn/nhãn cũ và test fixture chưa khai báo rõ tác quyền.
- Không nới lỏng nguyên tắc mới về suy luận tác giả. Các hồ sơ legacy thiếu trạng thái vẫn không được xem là bằng chứng đã xác minh; bài kiểm thử dương tính về quan hệ cùng tác giả được cập nhật để khai báo `authorshipStatus: verified` tường minh.
- Khôi phục nhãn công khai tương thích `Chưa thẩm định:` cho trạng thái unverified; bổ sung giải thích dài ở câu trả lời Literature. Khôi phục câu diễn đạt tranh luận học thuật trong `buildWorkAttributionNote` và Native Mộc Core.
- Giữ formatter cho đồng tác giả hỗ trợ cả trường `authors` và mảng `author` legacy; giữ fallback `Khuyết danh` cho đầu vào formatter không hợp lệ.
- Sửa kiểm thử Native Mộc mới để kiểm tra trực tiếp `ReasoningEngine` với bằng chứng đúng schema, tránh phụ thuộc parser/lexical matching của fixture tên chung.
- Run Validate Data ban đầu `48115082086` thất bại vì `system-map.json` chưa được sinh lại đồng bộ sau khi sửa `build_data_map.py`; Auto Update Manifests `48115081408` thành công và đã sinh map mới. Kết quả Validate Data sau map và Browser E2E cần được xác nhận riêng.
- Commit sửa hồi quy hiện tại cần Runtime, Data Validation, Browser E2E và Pages chạy lại trước khi batch quy thuộc được đánh dấu đạt.

### Runtime follow-up — xử lý giá trị author sai kiểu trong formatter

- Runtime run **48115856567** trên commit `6dc25aef08a392eaf37e19aa4f871a7d458e627d`: **726/727** đạt; test còn lại `invalid work values and non-string author fields do not throw`.
- Nguyên nhân: hồ sơ có thuộc tính `author` nhưng giá trị là object không hợp lệ được formatter coi như hồ sơ legacy thiếu tác giả, trả ra câu trạng thái thay vì fallback `Khuyết danh`.
- Sửa hẹp `formatWorkAttribution()`: khi trường `author` tồn tại nhưng không có giá trị tên hợp lệ và trạng thái tác quyền bị bỏ trống, dùng fallback `Khuyết danh`; không tự gán tên hoặc trạng thái xác minh.
- Cần chạy lại Runtime và Browser E2E trên commit này trước khi kết luận batch đạt.

## Đợt 1 — Batch: chặn quan hệ đơn tác giả ở lookup và UI hồ sơ

### Phát hiện từ call-site audit
- `DataHub.getWorksByAuthor()` khi đầu vào là ID tác phẩm vẫn chỉ chặn `unverified` và `disputed`; vì vậy bản ghi `anonymous` hoặc `co-authored` có trường `author` trùng tên có thể kích hoạt tìm tác phẩm theo một tác giả duy nhất.
- `renderEncyclopedia` lấy danh sách tác phẩm được nêu trong hồ sơ tác giả và cũng chỉ loại hai trạng thái trên; các bản ghi `anonymous`/`co-authored` có thể xuất hiện như tác phẩm của tác giả đang xem.

### Sửa chữa
- DataHub dùng `isSingleAuthorAttributionEligible()` tại cả hai điểm tạo quan hệ tác giả–tác phẩm; `anonymous`/`co-authored` vẫn có thể được tìm thấy trong khám phá chung, nhưng không được dùng làm đầu vào cho lookup một tác giả.
- UI hồ sơ tác giả chỉ đưa vào danh sách liên kết các bản ghi `verified` hoặc hồ sơ legacy thiếu trạng thái; `anonymous` và `co-authored` hiển thị ở nhóm hồ sơ-only với lý do riêng, không tạo cạnh quy thuộc đơn tác giả.
- Thêm hồi quy DataHub để truy vấn bằng ID tác phẩm anonymous/co-authored không trả ra danh sách works theo một tên tác giả.
- Không thay đổi dữ liệu, API, ID hoặc schema.
- Chạy Runtime, Data Validation, Browser E2E, manifest và Pages trên commit mới trước khi kết luận batch đạt.

## Đợt 1 — Batch: bảo toàn trạng thái thư mục qua Native RAG và kiểm chứng quan hệ

### Phát hiện
- `normalizeRecord()` trong Native Mộc Core luôn tạo trường `verificationStatus`, nhưng trước đây không lưu dấu hiệu trường đó có tồn tại trong bản ghi gốc hay không.
- Nếu áp dụng chính sách thư mục trên record đã chuẩn hóa, hồ sơ legacy sẽ bị nhầm thành một trường rỗng explicit và fail-closed không đúng chính sách tương thích.
- `ReasoningEngine` chỉ kiểm tra `authorshipStatus: verified` khi tính quan hệ cùng tác giả, chưa kiểm tra độc lập `verificationStatus`; bản ghi `needs-source` hoặc `source-listed-unreviewed` có thể tham gia vào khẳng định quan hệ đã xác lập.

### Sửa chữa
- `work-policy.js`: thêm `hasExplicitBibliographicStatus()`; `isRecommendationWork()` nhận diện cờ `verificationStatusPresent` từ các record đã chuẩn hóa, đồng thời giữ hành vi cho raw records.
- `moc-core.js`: `normalizeRecord()` giữ đúng giá trị và sự hiện diện của `verificationStatus` từ data/record, không dùng toán tử `||` làm mất giá trị explicit rỗng/null; `ReasoningEngine` chỉ dùng hồ sơ đủ điều kiện thư mục để xác lập cùng tác giả.
- Bổ sung test cho normalized legacy record, explicit empty status, needs-source và quan hệ so sánh.
- Không sửa dữ liệu gốc, ID, schema công khai hoặc API.

### Kiểm thử
- Cần Runtime, Data Validation, manifest, Browser E2E và Pages trên commit mới.
- RAG vẫn có thể hiển thị bản ghi cần nguồn như nội dung cần đối chiếu, nhưng không được dùng bản ghi đó để đưa ra kết luận cùng tác giả đã xác lập.

### Runtime follow-up — bổ sung import cho regression fixture

- Runtime run **48117404203** trên commit `9dd893aac03741f40004a95d6457e224defb90e2`: **728/729** đạt.
- Test duy nhất lỗi do `isRecommendationWork` được dùng trong fixture mới nhưng chưa được import trong `tests/work-policy.test.mjs`; không có assertion hoặc lỗi production liên quan.
- Thêm import bị thiếu; không đổi logic production.
- Chạy lại Runtime và Browser E2E sau sửa test.

### Thiết kế lại cờ hiện diện trạng thái thư mục — tránh marker nội bộ có thể bị giả lập

- Trong batch RAG, Runtime run **48117404203** đạt 728/729; lỗi duy nhất là thiếu import `isRecommendationWork` trong test mới. Import đã được bổ sung trong commit `8a72a4977546182612bf604347f222dc5dfb99c2`.
- Rà lại hợp đồng chuẩn hóa cho thấy marker `verificationStatusPresent` không cần thiết: `normalizeRecord()` có thể chỉ đưa thuộc tính `verificationStatus` vào output khi trường đó thực sự tồn tại ở data hoặc record nguồn.
- Chuyển sang mô hình omission-preserving: hồ sơ legacy thật sự không có trạng thái sẽ không có thuộc tính này sau chuẩn hóa; explicit blank/null/needs-source vẫn được giữ thành thuộc tính và fail-closed qua `isRecommendationWork()`.
- Loại marker presence tùy chỉnh khỏi policy, giảm nguy cơ một record tự đặt marker giả để bỏ qua kiểm tra trạng thái.
- Test được cập nhật để kiểm tra trực tiếp object có/không có thuộc tính. Runtime, Data Validation và E2E phải chạy lại trên commit tiếp theo.

## Đợt 1 — Batch: hợp nhất phân tích thơ vào năng lực Mộc

### Phát hiện
- \`js/main.js\` sở hữu \`POETRY_ANALYZER\` riêng để phân tích thanh điệu, thể thơ, vần và biểu tượng, rồi mới gọi \`MocAI.analyzePoem()\`. Đây là một tuyến phân tích song song nằm ngoài capability registry.
- \`LiteraryEngine\` và \`AnalysisCapability\` đã có bộ xử lý thanh điệu, vần, thể thơ, cấu trúc và kiểm tra thi luật; hai tuyến tính toán trùng nhiệm vụ và có thể đưa ra kết quả khác nhau.
- \`AnalysisCapability.analyzeWork()\` ghép tiêu đề, tác giả, mô tả và nội dung thành một chuỗi để chọn câu thơ trung tâm; metadata có thể bị tính nhầm như dòng thơ.
- Cùng hàm này gọi \`analyzeContext()\` (đã tính thể thơ và cấu trúc) rồi tính lại \`validatePoeticForm()\` và \`analyzeImageryAndDevices()\` lần nữa trên nội dung.

### Sửa chữa
- \`LiteraryEngine\`: tập trung quy tắc thanh Bằng/Trắc vào một helper và bổ sung báo cáo dòng/vần dùng chung bộ chuẩn hóa vần tiếng Việt hiện có.
- \`AnalysisCapability\`: ưu tiên văn bản nội dung thật khi có; bỏ metadata khỏi quá trình đếm dòng; tái sử dụng kết quả thể thơ/cấu trúc từ \`analyzeContext()\`; trả riêng Khúc Tán Thưởng, Lời Gợi Mở và báo cáo thi pháp thô cho Mộc.
- \`MocAI.analyzePoem()\`: chuyển sang gọi composite \`analysis.analyze\` một lần, đồng thời gọi Poetics để rút biểu tượng và Contemplative qua system capability gateway; ba năng lực dùng chung Request Context.
- \`js/main.js\`: loại bỏ bộ phân tích độc lập, chỉ hiển thị báo cáo do Mộc trả về; giữ cấu trúc thẻ và các phần giao diện hiện có.
- Bổ sung hồi quy cho báo cáo LiteraryEngine, Request Context/capability routing của Mộc và việc main.js không còn sở hữu bộ phân tích riêng.
- Không thay đổi API công khai \`MocAI.analyzePoem\`, ID dữ liệu, schema hoặc tệp dữ liệu; không tạo file/module mới.

### Kiểm thử
- Chờ Runtime, Data Validation, Browser E2E, Auto Update Manifests và GitHub Pages trên commit của batch.
- Batch chỉ được đánh dấu đạt sau khi các workflow liên quan kết thúc thành công; nghiệm thu toàn bộ Đợt 1–3 vẫn chưa được kết luận.

### Runtime follow-up — sửa lỗi cú pháp do template literal trong báo cáo thi pháp

- Runtime run **48186476552** trên commit `e52d3041bac535e1521ec535735a196da8c67d98` thất bại ở bước kiểm tra cú pháp JavaScript.
- Log chỉ rõ các dấu `\`` và `\${...}` còn escape thừa trong template literal mới của `LiteraryEngine.analyzePoemReport()`; đây là lỗi cú pháp của batch mới, không phải lỗi dữ liệu hay workflow.
- Sửa template literal về cú pháp JavaScript bình thường; đồng thời chuẩn hóa dấu chấm phẩy ở hai bộ kiểm tra thanh điệu.
- Lượt Runtime thất bại được giữ trong lịch sử. Chỉ kết luận batch đạt sau khi Runtime, Browser E2E, Data Validation, sinh manifest và Pages trên commit sửa lỗi hoàn tất thành công.


## Imported source batch: borghei/Claude-Skills — metadata and capability discovery

Source snapshot:
- Repository: https://github.com/borghei/Claude-Skills
- Source tree SHA: `8af464db1719d78007b18bb60079f805ab857739`
- Manifest: `cli/skills.json`, generated `2026-12-03T19:10:56+00:00`
- Source inventory: 411 skill packages / 21 domains / 16 domain agents / 6 built-in subagents / 1,099 declared Python tools / 27 slash-command files / 6 CI workflow files / 10 standards files.
- Manifest enumerates 6,367 files across skill packages.

Changes in this batch:
- Added `data/ai/claude-skills-index.json` with all 411 skill descriptors, complete package file-path inventories, domain mappings, 16 domain-agent descriptors, 6 built-in subagent descriptors, Python tool paths, commands, workflows and standards.
- Added `importedRegistries.claudeSkillsLibrary` and source provenance to `data/ai/capability-catalog.json`.
- Added `tests/moc-claude-skills-import.test.mjs` for inventory counts, unique IDs, agent-to-skill references, Mộc ownership, runtime boundaries and license notice.
- Every imported skill is currently `catalog-only`; every imported agent is a supervised workflow template owned by Mộc, not an independent runtime agent.
- Python tools are indexed but not copied or executed in the browser. No trained model checkpoint or inference runtime was imported.

Explicitly not completed in this batch:
- The 411 `SKILL.md` bodies, references, assets and Python implementations have not been copied into Văn Hiến.
- No new production capability has been activated. The existing 11-capability registry remains unchanged.
- Each skill/workflow still requires source review, adaptation to native Mộc contracts, security review and regression tests before activation.
- This is a metadata-ingestion checkpoint, not completion or acceptance of the full source integration.

Validation:
- Added automated regression tests; CI result is pending for the commit created by this batch.


### Registry identity correction

- Source manifest has three repeated display names across different domains: `ab-test-setup`, `customer-success-manager`, and `sales-engineer`.
- Imported skill IDs now use the full domain path, not the display name.
- Each domain agent's preloaded skills are resolved to exact source paths to avoid ambiguous name-based references.
- Regression test now checks path-based identity and exact agent-to-skill links.


### Repository-map path-reference correction

- CI found that upstream-relative `files` / `path` fields were being mistaken for local Văn Hiến dependencies by the repository-wide path scanner.
- The imported index now stores source package/file references as absolute upstream GitHub URLs and uses `upstreamPath` for source identity.
- This preserves the full upstream file inventory while preventing external source files from being treated as missing local assets.
- Regression tests were updated to validate upstream URL provenance and domain-scoped skill IDs.


### CI and deployment results — Claude-Skills metadata batch

Final generated-manifest checkpoint:
- Main commit after automated manifest refresh: `fb26ccaa9167efab4b7057ac866662d2f504d625`.
- Source integration commit: `e11741e681dda1d59e3b1ac9a0548d70f3894005`.
- Auto Update Manifests: **success**; generated static/revision manifests and data-system map, then committed the generated changes.
- Validate Data: **success** on `fb26ccaa9167efab4b7057ac866662d2f504d625`.
- Browser E2E — Mộc and public UI: **success** on the source integration commit.
- Deploy to GitHub Pages: **success**.
- Pages build and deployment: **success**.

Native runtime validation on the source integration commit:
- JavaScript syntax check: success.
- Relative module import check: success.
- Regression suite: 733 passed / 2 failed (735 total).
- The four new Claude-Skills import tests all passed.
- Two failures remain in existing poem-analysis behavior tests:
  - `tests/master-agent-dispatch.test.mjs` — expected the Khúc Tán Thưởng result, received the existing contemplation fallback.
  - `tests/moc-orchestrator-contract.test.mjs` — expected one contemplation question, received an empty list.
- These two poem-analysis failures were not changed as part of the external skill-library import and remain open; do not claim full runtime validation is green.

Integration boundary:
- The source registry is present and validated, but all 411 skills remain catalog-only.
- The source skill bodies, references, assets and Python implementations are not yet copied or activated.
- The external repository is a procedural skills/tooling library, not a fine-tuned language model. The imported source does not provide a production model checkpoint.
- Keep the MIT + Commons Clause attribution and restriction in force.


## Claude-Skills full source pin into Mộc

- Upstream: https://github.com/borghei/Claude-Skills
- Pinned upstream commit: `8af464db1719d78007b18bb60079f805ab857739`
- Source tree SHA: `8af464db1719d78007b18bb60079f805ab857739`
- Git submodule: `third_party/claude-skills/`
- Inventory pinned: 9663 tree entries / 7589 file and symlink blobs / 74.70 MiB.
- 411 skill descriptors, 21 domains, 16 domain agents, 6 built-in subagents, 1,099 Python tool paths.
- Added `.gitmodules` and a gitlink pinning the complete upstream repository. This is a complete source dependency, not a duplicate copy of 75 MB of files in the parent Git object database.
- Index paths now resolve under `third_party/claude-skills/` after submodule initialization; upstream provenance remains.
- CI/development must initialize the submodule before any test/build step that reads skill bodies or scripts.
- Mộc remains the only production orchestrator. Agent definitions remain supervised workflows; Python scripts are not browser runtime capabilities.
- Runtime activation remains pending per-skill security review, native adapter implementation and regression testing.
- This source is a skills/tooling/prompt library, not a trained LLM checkpoint.
- Preserve upstream MIT + Commons Clause notices; no commercial resale/repackaging that violates the Commons Clause.


### Source tree identity verification
- Verified upstream commit: `8af464db1719d78007b18bb60079f805ab857739`.
- Verified upstream root tree: `42012982b503d8b87127624e9289ed87dddc7331`.
- Verified full recursive tree: 9,663 entries, not truncated.
- Verified parent repository gitlink at `third_party/claude-skills` points to the upstream commit SHA.


## Claude-Skills integration batch — 2026-12-09

Source-code checkpoint before this checkpoint-document update:
- `f0c36f6daacfeeacf07928dd896e3db0919580c6`

### Scope completed in this batch

- Added `js/ai/claude-skills-runtime.js`:
  - Loads the pinned skill index from the local site.
  - Discovers skills by canonical full-path ID and filters by domain/query.
  - Loads skill and agent Markdown only from the same-origin exported bundle.
  - Routes skill and supervised-agent prompts through Mộc's existing local Ngọc Thanh model adapter.
  - Rejects unsafe source paths and oversized inputs.
  - Returns an explicit unavailable status when no local model is connected.
  - Does not execute scripts, Python, shell, external APIs or autonomous side effects.
- Integrated the runtime into `js/ai/moc-master.js` with:
  - `MocAI.listImportedSkills()`
  - `MocAI.runImportedSkill()`
  - `MocAI.listImportedAgents()`
  - `MocAI.runImportedAgentWorkflow()`
  - `MocAI.getImportedSkillStatus()`
- Added `tools/build_claude_skills_bundle.py` to package indexed skill folders and associated source assets, agent definitions, subagents, command files, standards, workflow templates and Python tool source under `assets/claude-skills/`.
- Updated `.github/workflows/deploy.yml` to initialize the pinned submodule, build the same-origin bundle, and remove the raw submodule checkout before publishing.
- Added JavaScript runtime tests and Python bundle-builder tests.
- Added the runtime file to the Service Worker fallback asset list.
- Updated `docs/CLAUDE_SKILLS_INTEGRATION.md` with the runtime boundary and current limitations.

### Files changed

- `js/ai/claude-skills-runtime.js` (new)
- `js/ai/moc-master.js`
- `tools/build_claude_skills_bundle.py` (new)
- `tests/claude-skills-runtime.test.mjs` (new)
- `tests/test_claude_skills_bundle.py` (new)
- `.github/workflows/deploy.yml`
- `.github/workflows/validate-runtime.yml`
- `sw.js`
- `docs/CLAUDE_SKILLS_INTEGRATION.md`

### Commits

- `113ea94e60c6024475391d0f147999389710a58f` — add Mộc-owned skill runtime bridge.
- `b36fe73a6ad3f1725c7e95a751cf5814753836b9` — expose skill and supervised-agent methods on Mộc.
- `7158526cbaf294848f329599e39cc3cc88f9b058` — resolve skill guidance from local static bundle.
- `124714ff07e5231218944ad56aec0018e732f33d` — add static bundle builder.
- `8dfe56b1dc6838d74db703814222fe309f0dce76` — add bundle builder tests.
- `e943f393ae3ee37ebc01bd5a8260f221538fff16` — harden bundle export and avoid duplicate copies.
- `bf83e944dcb24f6971df736276ccdde807f68dd3` — build and publish local skill bundle.
- `cc2e94dfefceaf4561ddcbbbccd34c4c461bab24` — add bundle-builder CI test.
- `176a3a9cad34f4656344103d792a1d374c3fdc20` — add skill-runtime regression tests.
- `cd17ee29ac49b6189046a46ee1a7c4b0a271e3da` — run bundle-builder test before JS regression suite.
- `d38ec3964a1149c01c32e8636bf626116e85792b` — add runtime bridge to Service Worker fallback.
- `f0c36f6daacfeeacf07928dd896e3db0919580c6` — document runtime bridge and boundaries.

### Validation results

- JavaScript syntax checks: **passed**.
- Relative import checks: **passed**.
- Claude-Skills runtime tests: **passed** (discovery, model-not-connected gate, local-model dispatch, supervised agent workflow, unsafe path rejection).
- Claude-Skills bundle-builder tests: **passed**.
- Bundle build in deployment job: **passed**.
- Deployment preflight and Pages publish step: **passed**; the overall workflow was cancelled by the concurrency group after a subsequent push, so final deployment state must be confirmed from the latest run.
- Full JavaScript regression suite: **not green**. Two existing poem-reflection/orchestrator tests still fail; the Claude-Skills tests pass. The unrelated failures were not modified in this batch.
- Browser E2E run was still in progress when this checkpoint was written.

### Current capability boundary

- The 411 skill packages are now bundled as local procedural source and discoverable by Mộc.
- Skill/agent prompt execution is wired to the local-model adapter, but production currently has no connected Ngọc Thanh model. Calls therefore return `LOCAL_MODEL_NOT_CONNECTED`; no generated skill output is claimed.
- Python tools are bundled as source only. The 1,099 tools have not all been ported to native JavaScript or approved host adapters and are not executable in the browser.
- Agent definitions remain supervised workflow templates; they do not become independent autonomous agents.
- This batch does not claim that all 411 skills or 1,099 Python tools have passed per-item verification or are fully production-activated.



## Completed batch: curate Claude-Skills for Mộc — 2026-12-09

Code checkpoint before this checkpoint-document update:
- `4626b49a3f32eff1c1d5ab40c57c549ef842c4da`
- Changes committed directly to `main`; no PR created.

### Selection result

- Upstream source remains pinned at `8af464db1719d78007b18bb60079f805ab857739`.
- Active Mộc skill index reduced from **411 to 91** packages; **320** unrelated packages removed from the active index and deploy bundle.
- Active domains reduced from 21 to 11.
- Selected domain-agent templates reduced from 16 to 5: `cs-tech-lead`, `cs-design-lead`, `cs-product-manager`, `cs-ux-researcher`, `cs-data-analyst`. Each retained template's declared skill dependencies are present in the selected catalog.
- Python source inventory reduced from 1,099 to 273 files by retaining only Python files belonging to selected skill packages. They remain source code and are not executable in the browser runtime.
- Six built-in subagent source definitions remain inventoried as supervised templates.
- The complete upstream submodule was not deleted or modified. Excluded packages remain available in the pinned source for provenance and later reassessment; they are not part of Mộc's active catalog or deployment bundle.

### Selection criteria

Retained capabilities aligned with Mộc's current scope and Văn Hiến maintenance:
- Literary/editorial support, research and literature review, evidence analysis and synthesis.
- Learning, knowledge operations, documentation and Markdown/HTML publishing.
- Planning, issue triage, QA scenarios, product/UI/UX design and supervised workflow coordination.
- Engineering quality, security review, prompt governance, RAG/context design, testing and maintenance of Văn Hiến.

Excluded unrelated commercial-growth, sales, finance, HR, legal-specialist, executive-advisory and vertical-industry packages. This is a scope curation, not a claim that all retained skills are production-ready.

### Files changed

- `data/ai/claude-skills-index.json`: active skill array, counts, domain counts, selected agent dependencies, Python source list and curation metadata.
- `data/ai/capability-catalog.json`: synchronized active/source inventory counts and selection policy.
- `tests/moc-claude-skills-import.test.mjs`: assertions updated for 91 active skills, 320 excluded skills, 5 retained domain agents and 273 selected Python files.
- `docs/CLAUDE_SKILLS_INTEGRATION.md`: records selection scope and limitations.
- `docs/REVIEW_CHECKPOINT.md`: this checkpoint.

### Validation state

- Not yet verified: the new runtime CI, bundle build and deployment after the curation commit.
- Must verify that the generated bundle contains only indexed skill packages and selected Python files, then inspect CI results.
- The complete Claude-Skills source remains pinned; only the active Mộc selection was reduced.


### Follow-up validation after curation — 2026-12-09

Latest code/data checkpoint before this note:
- `244d7ba815adfe92415632437cbfac9eb20a1ebf` (includes generated manifest/map refresh after the curation commit).

Verified:
- Curated Claude-Skills import contract test passed: 91 selected, 320 excluded, 5 retained domain agents, 273 selected Python source files.
- Claude-Skills bundle-builder unit test passed.
- JavaScript syntax checks passed.
- Relative-import checks passed.
- Data validation passed on `244d7ba815adfe92415632437cbfac9eb20a1ebf`: https://github.com/thandanh83-sys/van_hien/actions/runs/48204383743
- Auto-generated manifests and data-system/repository maps completed successfully: https://github.com/thandanh83-sys/van_hien/actions/runs/48204341343
- GitHub Pages build and deployment completed successfully: https://github.com/thandanh83-sys/van_hien/actions/runs/48204374992

Runtime regression status:
- The runtime workflow passed JavaScript syntax, relative imports and Claude-Skills bundle-builder checks.
- The complete JavaScript suite reported 738 passed / 2 failed out of 740 tests. The two failures are in the existing poem-reflection/orchestrator contracts (`tests/master-agent-dispatch.test.mjs` and `tests/moc-orchestrator-contract.test.mjs`), outside this curation change. The new Claude-Skills import assertions passed.
- Do not mark the full runtime suite green until those two failures are resolved separately.

The deployment build confirms the filtered static bundle can be produced. It does not activate the 91 skills for production inference: no local language model is connected, and Python source files remain non-executable until individually reviewed and adapted.


## Corrective batch: Claude-Skills chuyển thành native Mộc Skill — 2026-12-09

### Kiến trúc đã sửa

- Loại bỏ `js/ai/claude-skills-runtime.js` và các API `listImportedSkills/runImportedSkill/listImportedAgents/runImportedAgentWorkflow` khỏi Mộc.
- Xóa static bundle builder, test của builder, runtime prompt-loader tests.
- Deploy không checkout submodule, không tạo `assets/claude-skills`, không đóng gói Markdown/Python source.
- Gỡ runtime bridge khỏi Service Worker và static asset manifest.
- Mộc giữ một Skill Engine nội tại; mọi Skill chuyển đổi phải trở thành mã JavaScript thuộc Mộc và được gọi qua API của Mộc.

### Native implementation đầu tiên

- Nguồn: `marketing/copy-editing` (Seven Sweeps, đã đọc SKILL.md và các script liên quan).
- Code thực thi: `js/ai/skills-engine.js`.
- Skill ID nội tại: `editorial-review`.
- Chủ quản: `MocAI`; năng lực nền: `language`.
- API: `reviewEditorialText`, `runNativeSkill`, `getNativeSkillInfo`.
- API công khai của Mộc: `MocAI.listNativeSkills()`, `MocAI.getNativeSkillInfo()`, `MocAI.runNativeSkill()`.
- Có test về clarity, specificity, proof, giới hạn thể loại văn học/học thuật, input lỗi và registry ownership.

### Tình trạng migration

- 91 Skills đã chọn để đánh giá.
- 1 Skill đã chuyển thành native JavaScript.
- 90 Skill còn chờ đọc, đối chiếu trùng lặp, hợp nhất hoặc port.
- Chưa chuyển Agent definitions thành Agent riêng; Mộc vẫn là orchestrator duy nhất.
- 273 Python source files không được xem là 273 công cụ đã hoạt động; chưa có Python tool nào được kích hoạt.
- `third_party/claude-skills/` chỉ còn là nguồn tham chiếu ghim trong quá trình phát triển, không phải dependency runtime hay gói deploy.

### Kiểm thử

- Hai test mới cho editorial review và native registry đã được thêm.
- Chờ kết quả CI tại commit hiện tại trước khi xác nhận batch hoàn tất.
- Hai lỗi poem-reflection/orchestrator từng ghi nhận ở các batch trước vẫn cần được theo dõi riêng; không gán chúng cho thay đổi này nếu chưa có đối chiếu baseline.

### Nguyên tắc tiếp tục

Mỗi batch phải port logic thực thi thật từ nguồn vào module Mộc hiện có, hợp nhất phần trùng lặp, bổ sung test và cập nhật checkpoint. Không tái tạo runtime đọc prompt, bundle tài liệu hay catalog giả làm năng lực.


## Native Mộc skill conversion — follow-up checkpoint 2026-12-09

Latest verified code commit before this note:
- `142bb11c85cb90790aeb9b4d9df003c69a99463e`
- Auto-generated manifest/repository-map refresh: `2ad492ab10a886211c18d54c6a23ddf7bf5550fd`

### Native ownership and API

- `claude-skills-runtime.js` removed; Mộc no longer loads upstream SKILL.md files or dispatches their prompts to a model.
- Bundle builder and its tests removed; deployment no longer packages a Claude-Skills static bundle or checks out the source submodule.
- Mộc Skill Engine now owns a native JavaScript skill registry in `js/ai/skills-engine.js`.
- `MocAI` exposes `listNativeSkills()`, `getNativeSkillInfo()`, `runNativeSkill()`, `listCoreCapabilities()`, and `runCoreCapability()`.
- The original 11 specialist capabilities remain registered; the 12 shared/core capability handlers are callable through the Mộc-owned Skill Engine.

### Converted/merged source logic

1. `marketing/copy-editing` → native `editorial-review` in `js/ai/skills-engine.js`, owned by `MocAI` under the existing `language` foundation. Implements deterministic editorial sweeps and explicitly labels heuristic limitations.
2. `research/dossier` and `research/litreview` → partially merged into the existing `evidence-calibration` handler, not duplicated as new capabilities. Adds source-independence grouping, dependent/unknown origin distinction, retracted-source exclusion, quality-metadata gaps and high-significance triangulation warnings.
3. Evidence calibration remains non-verifying: source quality/independence is not asserted unless the caller supplies the relevant metadata. It never marks a claim verified.

### Migration accounting

- 411 upstream packages; 320 excluded from Mộc's selected scope.
- 91 selected for review/conversion.
- 1 fully native Mộc Skill implementation.
- 2 source Skills partially merged into an existing capability.
- 88 selected Skills still awaiting review/merge/port.
- No Claude-Skills Agent is activated as an independent Agent; Mộc remains the only orchestrator.
- No Python CLI tool is active in the browser runtime.
- Pinned `third_party/claude-skills/` remains a development-time source reference only; it is not a runtime or deployment dependency.

### Validation

- New native editorial and evidence-triangulation tests pass.
- Mộc source-migration/native-registry contract test passes.
- Runtime CI on commit `142bb11c85cb90790aeb9b4d9df003c69a99463e`: 738/740 JavaScript tests passed. Two failures remain in existing poem-reflection/orchestrator tests (`tests/master-agent-dispatch.test.mjs`, `tests/moc-orchestrator-contract.test.mjs`); they are outside the skill-conversion files.
- Data validation and GitHub Pages deploy succeeded on refreshed commit `2ad492ab10a886211c18d54c6a23ddf7bf5550fd`.
- Browser E2E status was still running when this checkpoint was written; do not mark it passed until its workflow result is available.

Continue by reading the selected upstream implementation and tests, then port each useful algorithm into the existing Mộc module that owns the same responsibility. Do not reintroduce prompt loading, source bundles, or parallel Claude runtime APIs.


### Browser E2E follow-up — 2026-12-09

- Browser E2E completed successfully: https://github.com/thandanh83-sys/van_hien/actions/runs/48207301097
- GitHub Pages deployment completed successfully for the native skill conversion: https://github.com/thandanh83-sys/van_hien/actions/runs/48207392628
- The runtime JavaScript suite still has the two separately recorded poem-reflection/orchestrator failures; browser E2E success does not clear those unit/regression failures.

## Native Mộc skill conversion — accessibility audit batch — 2026-12-09

Code checkpoint:
- Latest source commit: `08a66bc51fa71175f92411b3c75571c8e3fec55c`.
- Manifest refresh after source/index changes: `0f0278918afcbed7d104d21559eff1ca2344de74`.
- All changes were committed directly to `main`; no PR was created.

### Skill converted

- Source skill: `engineering/a11y-audit` from the pinned Claude-Skills source.
- Native Mộc Skill ID: `a11y-audit`.
- Owner: `MocAI`.
- Registry: `js/ai/skills-engine.js`.
- Implementation: `js/ai/native-skills/a11y-audit.js`.
- Public invocation: `MocAI.runNativeSkill("a11y-audit", input)`.
- Metadata lookup: `MocAI.getNativeSkillInfo("a11y-audit")`.

Implemented native JavaScript checks:
- HTML document language, missing image alt, heading-level jumps, form-control labels, generic link names, duplicate IDs, positive tabindex and selected landmark rules.
- WCAG AA/AAA contrast calculation for hex and rgb colors.
- CSS same-rule color/background contrast scan, with unresolved colors explicitly reported.
- Input-size and option validation; no file-system, shell, network or external side effects.

Boundaries:
- Static source analysis only; it does not inspect runtime-generated DOM or computed browser styles.
- It does not resolve CSS inheritance, cascade, variables, gradients or image backgrounds.
- It does not perform screen-reader, keyboard, user testing or full WCAG conformance assessment.
- This is a native JavaScript implementation of the reviewed skill's documented scope, not execution of the upstream Python scripts.

### Files changed

- `js/ai/native-skills/a11y-audit.js` — new native implementation.
- `js/ai/skills-engine.js` — register and expose the new skill.
- `tests/native-a11y-audit.test.mjs` — tests for core violations, compliant examples, contrast, CSS parsing, Mộc registry and invalid input.
- `data/ai/claude-skills-index.json` — mark `engineering/a11y-audit` as native-implemented.
- `data/ai/capability-catalog.json` — synchronize migration inventory.
- `docs/CLAUDE_SKILLS_INTEGRATION.md` — document behavior and limitations.

### Migration accounting after this batch

- Selected skills: 91.
- Fully native Mộc Skills: **2** (`editorial-review`, `a11y-audit`).
- Partially merged source skills: **2** (`research/dossier`, `research/litreview`).
- Selected skills pending review/merge/port: **87**.
- Python tools activated: 0.
- Claude-Skills agents ported as independent agents: 0; Mộc remains the only orchestrator.
- Production model activation: not established by this batch.

### Validation status

- Regression test file added, but no successful GitHub Actions runtime run was returned for the test commit during this session.
- A local Node test run could not be performed because the execution environment could not resolve GitHub for cloning the repository.
- Therefore syntax, runtime behavior and regression tests remain **pending CI verification**; do not mark this batch as fully validated until the workflow passes.
- The auto-generated repository/capability manifest refresh completed in the repository history; that does not substitute for the runtime regression suite.

### Next step

Continue with the next selected skill only after reviewing its source and dependencies. Port one coherent capability at a time, merge overlaps into existing Mộc handlers, add regression tests, verify the runtime workflow, then update this checkpoint.

## Native workflow toolkit conversion — 2026-12-09

### Scope completed in this batch

Read the upstream Skill instructions for the six source packages below and implemented reviewed deterministic JavaScript functions. This is a partial port of each Skill's described workflow, not a claim that every upstream feature or Python script was reproduced.

- `engineering/agent-harness` → `agent-transcript-evaluation`
- `engineering/bug-diagnosis` → `bug-diagnosis-validation`
- `engineering/changelog-generator` → `changelog-generation`
- `project-management/discovery/identify-assumptions` → `assumption-mapping`
- `project-management/execution/dependency-map` → `dependency-mapping`
- `workflow/skill-router` → `skill-intent-routing`

### Files changed

- `js/ai/native-skills/workflow-toolkit.js` — six deterministic native handlers.
- `js/ai/skills-engine.js` — imports and registers six handlers in the single Mộc native registry.
- `tests/native-workflow-toolkit.test.mjs` — unit and registry tests for valid, invalid, boundary, cycle and regression cases.
- `data/ai/claude-skills-index.json` — records six source Skills as native-implemented.
- `data/ai/capability-catalog.json` — updates native implementation inventory.
- `docs/CLAUDE_SKILLS_INTEGRATION.md` — documents APIs, scope and limitations.

### Runtime APIs

All six are exposed through the existing `MocAI.runNativeSkill(skillId, input)` API. No second orchestrator, external skill loader, Python execution, shell execution or network action was added.

### Migration accounting

- Selected source Skills: 91.
- Native Mộc implementations: **8** (`editorial-review`, `a11y-audit`, plus the six listed above).
- Partially merged source Skills: **2** (`research/dossier`, `research/litreview` → existing `evidence-calibration`).
- Selected Skills still pending review/merge/port: **81**.
- Do not count partial merges as completed full ports.
- Python tools activated: 0.
- Independent upstream Agents ported: 0.
- Local production model connection: not verified by this batch.

### Validation status

- Added test coverage in `tests/native-workflow-toolkit.test.mjs`.
- GitHub Actions result for this batch has not yet been inspected; do not mark CI green until the run is fetched and the job/test result is confirmed.
- The two previously documented poem-reflection/orchestrator regression failures remain separate and must not be silently reclassified.

### Next

Continue in small reviewed batches. Read upstream source and relevant tests for each selected Skill; merge overlapping functions into the existing 11 specialist capabilities or 12 shared capabilities where appropriate; only create a separate native Skill for distinct reusable functions. Update both migration inventories and this checkpoint after each batch. Verify CI before calling a batch stable.

### CI verification follow-up — workflow toolkit batch

- Runtime workflow run: https://github.com/thandanh83-sys/van_hien/actions/runs/48215016861
- JavaScript suite: **753 tests, 751 passed, 2 failed**.
- Both failures are the same existing poem-reflection/orchestrator expectations:
  - `tests/master-agent-dispatch.test.mjs`: "Mộc owns poem reflection and analysis entry points used by the UI".
  - `tests/moc-orchestrator-contract.test.mjs`: "Mộc routes standalone poem analysis through its composite Analysis and Poetics capabilities".
- New `native-workflow-toolkit.test.mjs` tests pass; the previously failing migration-contract assertions and CSS/dependency tests were corrected, and the latest run reports no failures in those new/updated tests.
- JS syntax check and relative import check passed.
- Data validation passed: https://github.com/thandanh83-sys/van_hien/actions/runs/48215017110
- Browser E2E and deployment were still in progress/cancelled respectively at checkpoint time; do not mark them successful without a completed run.
- Overall runtime CI remains red because of the two poem routing tests; do not label the full repository regression suite green.

## Discovery and delivery toolkit conversion — 2026-12-09

Read the upstream Skill instructions for five additional selected packages and implemented native JavaScript functions in the existing workflow toolkit.

- `project-management/discovery/brainstorm-ideas` → `product-idea-ranking`
- `project-management/discovery/interview-synthesis` → `interview-evidence-synthesis`
- `project-management/execution/post-mortem` → `blameless-postmortem`
- `project-management/execution/release-notes` → `release-notes`
- `project-management/execution/test-scenarios` → `test-scenario-audit`

Changed files:
- `js/ai/native-skills/workflow-toolkit.js`
- `js/ai/skills-engine.js`
- `tests/native-discovery-delivery.test.mjs`
- `tests/moc-claude-skills-import.test.mjs`
- `data/ai/claude-skills-index.json`
- `data/ai/capability-catalog.json`
- `docs/CLAUDE_SKILLS_INTEGRATION.md`

Migration count after this batch:
- Native Mộc implementations: **13**.
- Partial merges: **2** (dossier and literature review into evidence calibration).
- Pending selected source Skills: **76**.
- Total source packages with some implementation or merge: **15/91**; partial merges are not counted as completed ports.

Tests added for ranking, interview evidence thresholds, postmortem action ownership, release-note breaking-change fields, QA category coverage, and Mộc API registration.

CI for this new batch was triggered by commit `41efc50c67652c324fe7a550d07fe4c48c03458f`; final result must be checked before calling the batch stable. Previous runtime run for the earlier batch had 751/753 passing, with two unrelated poem-reflection/orchestrator tests failing.

### CI verification follow-up — discovery/delivery batch

- Runtime workflow: https://github.com/thandanh83-sys/van_hien/actions/runs/48215321663
- JavaScript syntax and relative-import checks passed.
- The complete suite still fails on exactly the same two poem-reflection/orchestrator tests recorded above; no new failures were reported in the 5 discovery/delivery tests or the native workflow toolkit tests.
- Data validation passed: https://github.com/thandanh83-sys/van_hien/actions/runs/48215321577
- Manifest update passed: https://github.com/thandanh83-sys/van_hien/actions/runs/48215321478
- Deploy run was cancelled by workflow concurrency; this batch does not claim a new successful Pages deployment.

## Operational progress reporting capability — 2026-12-09

### Implemented

Added Mộc-native progress tracker:
- `js/ai/native-skills/progress-reporting.js`
- Registered `progress-reporting` in `js/ai/skills-engine.js` under existing `coordination` capability.
- Exposed through existing `MocAI.runNativeSkill("progress-reporting", ...)` API.
- Added `tests/native-progress-reporting.test.mjs`.
- Added catalog entry `importedRegistries.operationalReporting`.
- Documented in `docs/CLAUDE_SKILLS_INTEGRATION.md`.

Supported operations: start task, update step, add/resolve blocker, attach verification evidence, finish task with completion gates, retrieve one task, generate aggregate report with optional event history, clear task.

### Integrity rules

- Progress percentage derives only from completed declared steps.
- A task cannot become `completed` while steps remain, blockers remain unresolved, or no verification has passed.
- Each state change is appended to an event ledger with timestamp.
- Report separates status, current/remaining steps, blockers and verification evidence.

### Important limitations

- Tracker is currently in-memory for the current page session; reload loses data unless a host integration exports and persists it.
- Only tasks explicitly registered through the tracker are visible. Existing Mộc orchestrator, imported Skills and GitHub Actions are not yet automatically instrumented.
- This batch provides a real native tracker API, not a claim of automatic whole-system monitoring or background reporting.

### Validation

- Test file: `tests/native-progress-reporting.test.mjs`.
- CI run must be checked after the latest commit before reporting the suite as passed.

### CI result — progress reporting tracker

- Native runtime run for tracker commit: https://github.com/thandanh83-sys/van_hien/actions/runs/48216290976
- Result: **764 tests, 761 passed, 3 failed**.
- The 3 failures are pre-existing poem reflection/orchestration contract assertions:
  - `tests/master-agent-dispatch.test.mjs`: Mộc poem reflection entry point.
  - `tests/moc-orchestrator-contract.test.mjs`: Mộc poem-analysis routing.
  - `tests/moc-orchestrator-contract.test.mjs`: 11-capability/orchestrator contract.
- New `tests/native-progress-reporting.test.mjs` is included in this run and has no reported failure.
- Data validation passed: https://github.com/thandanh83-sys/van_hien/actions/runs/48216290977
- Deployment for the tracker commit was cancelled by concurrency: https://github.com/thandanh83-sys/van_hien/actions/runs/48216290870
- Do not claim the full runtime suite or deployment passed.

## Claude-Skills native conversion — Batch 3: project operations (2026-12-09)

### Source guidance reviewed
- `project-management/execution/status-update-generator/SKILL.md`
- `project-management/execution/issue-triage/SKILL.md`
- `project-management/execution/summarize-meeting/SKILL.md`

### Native JavaScript implementation
- `generateProjectStatusUpdate()` → `project-status-update`: explicit R/Y/G status, five executive sections, watermelon-status and completeness linting.
- `auditIssueTriage()` → `issue-triage-audit`: state-transition checks, reproduction gate for bugs, handoff brief checks, duplicate/rejection metadata and stale needs-info check.
- `summarizeMeeting()` → `meeting-summary`: structured discussion, numbered decisions, rationale/decider checks, action owner/date checks and open-question ownership.
- Implementation: `js/ai/native-skills/workflow-toolkit.js`.
- Registry: `js/ai/skills-engine.js`.
- Tests: `tests/native-project-operations.test.mjs`.
- Catalogs updated: `data/ai/claude-skills-index.json`, `data/ai/capability-catalog.json`.
- Documentation updated: `docs/CLAUDE_SKILLS_INTEGRATION.md`.

### Conversion counts
- Native completed source Skills: **16/91**.
- Partial merges: **2/91** (`research/dossier`, `research/litreview` into evidence calibration).
- Pending source Skills: **73/91**.
- Some implementation/merge: **18/91**; partial merges are not counted as complete.

### Safety and scope
- No Python CLI, external tracker API, email sender, autonomous state mutation or parallel agent was enabled.
- Status color is user-supplied; missing evidence is reported, not invented.
- Meeting summaries remain drafts requiring participant review.
- CI for this batch must be checked before calling it stable; do not infer a passing workflow from the presence of tests.

### CI verification follow-up — Batch 3

Code implementation commit: `42bb33cef158c3543beeda5a0d511c9275623cf8`.

- Native runtime workflow: **764 tests, 761 passed, 3 failed**. The 3 failures are the existing poem reflection/orchestrator contract cases:
  - `tests/master-agent-dispatch.test.mjs`: Mộc poem reflection entry point returned generic fallback instead of the expected orchestrated response.
  - `tests/moc-orchestrator-contract.test.mjs`: existing 11-capability count assertion (expected 13, actual 14).
  - `tests/moc-orchestrator-contract.test.mjs`: standalone poem-analysis routing / ContemplativeEngine contract.
- The five new tests in `tests/native-project-operations.test.mjs` passed in this run; no new batch-specific test failure was reported.
- Data validation: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/48216997950
- Browser E2E: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/48216997971
- GitHub Pages deployment: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/48216997951
- Manifest update: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/48216998014
- Runtime workflow: **failure** — https://github.com/thandanh83-sys/van_hien/actions/runs/48216998101

Batch 3 conversion tests are green, but the full runtime suite is not green. The three unrelated existing orchestration/poem contract failures remain open and are not silently classified as passed.

## Claude-Skills native conversion — Batch 4: discovery and planning (2026-12-09)

### Source guidance reviewed
- `project-management/discovery/brainstorm-experiments/SKILL.md`
- `project-management/discovery/plan-grilling/SKILL.md`

### Native JavaScript implementation
- `designProductExperiments()` → `experiment-design`: validates explicit XYZ percentage, target segment, action, product type, timebox, counter-metric and minimum sample; suggests bounded methods using lexical signals.
- `auditPlanDecisionLog()` → `plan-decision-audit`: validates decision dependencies, cycles, source-backed facts, confirmed assumptions, deferrals, recommendation and current question frontier.
- `auditWorkflowSpecification()` → `workflow-spec-audit`: validates trigger, one actor per step, checkpoints, output destination, done criteria and open questions.
- Implementation: `js/ai/native-skills/workflow-toolkit.js`.
- Registry: `js/ai/skills-engine.js`.
- Tests: `tests/native-discovery-planning.test.mjs`.
- Catalogs updated: `data/ai/claude-skills-index.json`, `data/ai/capability-catalog.json`.

### Conversion counts
- Native completed source Skills: **18/91**.
- Partial merges: **2/91** (`research/dossier`, `research/litreview`).
- Pending source Skills: **71/91**.
- Some implementation/merge: **20/91**.
- `plan-grilling` has two native check functions but is counted as one source Skill.

### Scope
- Experiment method selection is a lexical heuristic, not a market benchmark or statistical power calculation.
- No experiment is executed and no analytics or external tracker is connected.
- Decision and workflow checks validate structure, not truth or decision quality.
- CI for this batch must be checked before marking it stable.

### CI verification follow-up — Batch 4

Final test-aligned code checkpoint: `e21f7e7f29541821b1c01cb90b5e75c1b01a4082`.

- Native runtime workflow: **775 tests, 773 passed, 2 failed**.
- The only remaining failures are the existing poem reflection/orchestration contracts:
  - `tests/master-agent-dispatch.test.mjs`: expected the poem reflection entry point to be owned by Mộc, but received the generic fallback.
  - `tests/moc-orchestrator-contract.test.mjs`: standalone poem analysis through composite Analysis and Poetics / ContemplativeEngine contract.
- The migration counter test was synchronized to the new 18-source-Skill state and passes.
- All new project operations and discovery planning tests pass in the 775-test run.
- Data validation: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/48217855117
- Manifest update: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/48217855149
- GitHub Pages deployment: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/48217855055
- Runtime workflow: **failure only on the two pre-existing poem/orchestration tests** — https://github.com/thandanh83-sys/van_hien/actions/runs/48217855020

Batch 4 native conversion tests pass. Full runtime CI remains not green because the two unrelated poem/orchestration failures are still open.

## Claude-Skills native conversion — Batch 5: AI engineering and code quality (2026-12-09)

### Source guidance reviewed
- `engineering/agent-designer/SKILL.md`
- `engineering/agent-protocol/SKILL.md`
- `engineering/agent-workflow-designer/SKILL.md`
- `engineering/agentic-evaluation-framework/SKILL.md`
- `engineering/ai-security/SKILL.md`
- `engineering/code-reviewer/SKILL.md`
- `engineering/focused-fix/SKILL.md`

### Native JavaScript implementation
- `designAgentSystem()` → `agent-system-design` — single-orchestrator architecture blueprint.
- `buildToolProtocolSchema()` → `tool-protocol-schema` — MCP, OpenAI function schema and validated A2A Agent Card.
- `mapDependencies()` extended and reused for `agent-workflow-designer` → `dependency-mapping` — DAG layers, topology label, bounded retries, timeout and idempotency checks.
- `evaluateAgentRuns()` → `agent-evaluation` — weighted rubric and recorded pairwise / inter-rater comparisons.
- `auditAISecurityText()` → `ai-security-audit` — bounded static patterns for selected prompt/code/tool risks.
- `reviewCodeDiff()` → `code-review-precheck` — heuristic added-line diff scan.
- `auditFocusedFixScope()` → `focused-fix-scope` — file/line budget, allowlist and test-change gate.

Changed files:
- `js/ai/native-skills/workflow-toolkit.js`
- `js/ai/skills-engine.js`
- `tests/native-agent-engineering.test.mjs`
- `tests/moc-claude-skills-import.test.mjs`
- `data/ai/claude-skills-index.json`
- `data/ai/capability-catalog.json`
- `docs/CLAUDE_SKILLS_INTEGRATION.md`

### Conversion counts
- Native completed source Skills: **25/91**.
- Partial merges: **2/91**.
- Pending source Skills: **64/91**.
- Unique native registry definitions: **26**, including two Mộc-internal capabilities outside the imported 91.
- `agent-workflow-designer` is merged into the existing `dependency-mapping` registry entry.

### CI result
For code/test checkpoint `9836a7e3893996a5f9125c118257322e9bd8a0da`:
- Runtime CI: **783 tests, 781 passed, 2 failed**. The two failures remain the pre-existing poem reflection/orchestrator contracts (UI poem reflection fallback and standalone poem analysis through Analysis + Poetics).
- New agent engineering test batch is green; JavaScript syntax and relative-import checks passed.
- Data validation: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/48233955849
- Runtime: **failure only on the two known poem/orchestrator contract tests** — https://github.com/thandanh83-sys/van_hien/actions/runs/48233955825
- Deployment run was cancelled by concurrency while newer commits were pushed; this batch does not claim a deployment result.

These tools are bounded deterministic/heuristic implementations. No independent agent runtime, LLM judge, shell execution, external security scanner or tracker integration was enabled.

## Claude-Skills native conversion — Batch 6: platform operations and governance (2026-12-09)

### Source guidance reviewed
- `engineering/ci-cd-pipeline-builder/SKILL.md`
- `engineering/dependency-auditor/SKILL.md`
- `engineering/performance-profiler/SKILL.md`
- `engineering/playwright-pro/SKILL.md`
- `engineering/prompt-governance/SKILL.md`
- `engineering/spec-driven-workflow/SKILL.md`
- `engineering/context-engine/SKILL.md`
- `engineering/runbook-generator/SKILL.md`

### Native implementations
- `auditCICDPipeline()` → `pipeline-audit`
- `auditDependencyInventory()` → `dependency-inventory-audit`
- `analyzePerformanceEvidence()` → `performance-analysis`
- `analyzePlaywrightReports()` → `playwright-report-audit`
- `auditPromptGovernance()` → `prompt-governance-audit`
- `auditSpecification()` → `spec-requirements-audit`
- `planContextBudget()` → `context-budget-plan`
- `auditRunbook()` → `runbook-audit`

Implementation: `js/ai/native-skills/workflow-toolkit.js`; registry: `js/ai/skills-engine.js`; tests: `tests/native-operations-analysis.test.mjs`; migration contract updated.

### Conversion counts
- Native completed source Skills: **33/91**.
- Partial merges: **2/91**.
- Pending source Skills: **56/91**.
- Unique imported-native registry entries are lower than the source count where source Skills intentionally merge into an existing Mộc handler.
- CI for this batch is running; do not mark stable until the native runtime/data workflows complete and regression failures are inspected.

### Safety / evidence boundaries
All eight functions process caller-supplied static text or records. No CI workflow, package manager, profiler, browser, shell, live CVE feed, external prompt catalogue or operational command is executed. Each analyzer reports its heuristic or offline boundary.

## Claude-Skills native conversion — Batch 7: security, architecture, QA and engineering governance (2026-12-09)

Source Skills reviewed:
- `engineering/security-audit`
- `engineering/senior-architect`
- `engineering/senior-qa`
- `engineering/skill-security-auditor`
- `engineering/skill-tester`
- `engineering/tdd-guide`
- `engineering/tech-debt-tracker`
- `engineering/tech-stack-evaluator`
- `engineering/write-a-skill`

Native code:
- `validateSecurityAuditLedger()` → `security-audit-ledger`
- `reviewArchitecture()` → `architecture-review`
- `auditTestQuality()` → `test-quality-audit` (merged senior-qa + TDD guide)
- `auditAISecurityText()` extended for skill-security-auditor
- `auditSkillPackage()` → `skill-package-audit` (merged skill-tester + write-a-skill)
- `prioritizeTechnicalDebt()` → `technical-debt-plan`
- `evaluateTechnologyOptions()` → `tech-stack-evaluation`

Changed files: `js/ai/native-skills/workflow-toolkit.js`, `js/ai/skills-engine.js`, `tests/native-architecture-qa-governance.test.mjs`, migration index/catalog/contract.

Conversion counts after Batch 7: **42 native / 2 partial / 47 pending**. Registry entries: 40.

Boundaries: deterministic audits only; no independent security agents, target execution, live CVE lookup, LLM judge, AST-based repository analysis or live vendor research.

## Claude-Skills native conversion — Batch 8: developer experience and data governance (2026-12-09)

Source Skills reviewed:
- `engineering/code-tour`
- `engineering/codebase-onboarding`
- `engineering/data-quality-auditor`
- `engineering/deep-module-design`
- `engineering/design-auditor`
- `engineering/doc-drift-detector`
- `engineering/domain-modeling`
- `engineering/git-guardrails`

Native code:
- `auditCodeTour()` → `code-tour`
- `buildOnboardingGuide()` → `codebase-onboarding`
- `auditDataQuality()` → `data-quality-audit`
- `analyzeModuleDepth()` → `module-depth-analysis`
- `auditDesignTokens()` → `design-system-audit`
- `auditDocumentationDrift()` → `documentation-drift-audit`
- `lintDomainGlossary()` → `domain-glossary-audit`
- `auditGitCommandSafety()` → `git-command-safety`

Tests: `tests/native-developer-experience-data-governance.test.mjs`. Migration contract updated. Source index/catalog counts: **50 native, 2 partial, 39 pending**. Unique registered native Skill entries: 48.

The first batch CI caught two test/implementation mismatches: code-tour rationale note was one word below its stated 20-word gate, and feature-branch `--force-with-lease` was incorrectly caught as force-push. Both were corrected in follow-up commits. Full CI must be read from the most recent Actions run before this batch is declared stable.

Boundaries: these functions process caller-supplied data; no filesystem scan, data warehouse, live CSS cascade, Git hook installation, shell execution, or source-code AST scan is enabled.

## Claude-Skills native conversion — Batch 9: PR, prompt, QA, RAG, release and product planning (2026-12-09)

Source Skills reviewed:
- `engineering/interface-refinement`
- `engineering/pr-description-writer`
- `engineering/pr-review-expert`
- `engineering/prompt-engineer-toolkit`
- `engineering/qa-browser-automation`
- `engineering/rag-architect`
- `engineering/release-manager`
- `project-management/execution/roadmap-communication`
- `project-management/execution/story-mapping`
- `product-team/agile-product-owner`

Native implementation:
- `auditInterfaceRefinement()` → `interface-refinement-audit`
- `preparePRDescription()` → `pr-description`
- `analyzePRBlastRadius()` → `pr-review-analysis`
- `auditPromptGovernance()` extended for prompt-version constraint diffs and recorded output evaluation
- `analyzePlaywrightReports()` extended for visual diff metadata, prioritized QA findings and saved-HTML static checks
- `designRagPipeline()` → `rag-pipeline-design`
- `planReleaseManagement()` → `release-management`
- `communicateRoadmap()` → `roadmap-communication`
- `buildStoryMap()` → `story-map`
- `manageAgileBacklog()` → `agile-product-owner`

Tests: `tests/native-pr-rag-release-product.test.mjs`. Migration index/catalog/contract updated.
Counts: **60 native / 2 partial / 29 pending**. Native registry definitions: **56**.

Scope limitations:
- Prompt evaluations use supplied recorded outputs, never live model inference.
- Browser/visual QA uses supplied report and pixel-diff metrics; no browser or image comparator is launched.
- RAG is a planning blueprint, not an operational embedding/retrieval pipeline.
- PR review is heuristic and dependency-graph input-driven.
- Release/readiness functions do not deploy or tag releases.
- Product/roadmap results are plans from caller-provided assumptions, not stakeholder-confirmed decisions.

CI for this batch must be read before marking stable.

### CI verification follow-up — Batch 9

For implementation/test checkpoint `9f85a257cedb2c90c28590952ea76d79f4f95ab4`:
- Runtime suite: **820 tests, 818 passed, 2 failed**. Only the two established poem/orchestration contracts remain failing:
  - `tests/master-agent-dispatch.test.mjs`: poem reflection entry point falls back to generic response.
  - `tests/moc-orchestrator-contract.test.mjs`: standalone poem analysis / Analysis + Poetics composite route.
- No Batch 9 test failure is reported; PR/RAG/release/product, prompt-eval and Playwright evidence tests passed in this run.
- Data validation: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/48236618794
- Manifest update: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/48236618784
- Deployment run cancelled by concurrency — https://github.com/thandanh83-sys/van_hien/actions/runs/48236618866
- Runtime: **failure only on the two existing poem/orchestrator contracts** — https://github.com/thandanh83-sys/van_hien/actions/runs/48236618778

The data-map regeneration completed successfully after earlier stale-map runs. The two poem/orchestrator failures remain open and are not attributed to the newly ported Skills.

## Claude-Skills native conversion — Batch 10: product design, UX research and strategy (2026-12-09)

Source Skills reviewed:
- `product-team/design-direction`
- `product-team/design-system-lead`
- `product-team/product-designer`
- `product-team/product-manager-toolkit`
- `product-team/product-strategist`
- `product-team/research-summarizer`
- `product-team/roadmap-communicator`
- `product-team/spec-to-repo`
- `product-team/ui-design-system`
- `product-team/ux-researcher-designer`
- `product-team/ux-writing`

Native implementations:
- `generateDesignDirectionSpec()` → `design-direction-spec`
- `generateDesignTokenSystem()` → `design-token-system` (design-system-lead + ui-design-system merged)
- `generateUserResearchArtifacts()` → `user-research-design` (product-designer + ux-researcher-designer merged)
- `scoreProductManagement()` → `product-management-toolkit`
- `auditProductStrategy()` → `product-strategy-audit`
- `gradeResearchInsights()` + `runResearchSynthesis()` integrated into existing `interview-evidence-synthesis`
- `roadmap-communicator` merged into existing `roadmap-communication`
- `decomposeSpecToRepo()` → `spec-to-repo-plan`
- `auditUXCopy()` → `ux-copy-audit`

Tests: `tests/native-product-design-research.test.mjs`. Index/catalog/migration contract updated.
Counts after batch: **71 native / 2 partial / 18 pending**. Registry definitions: **63** including internal utilities.

### Boundaries
- Design palette/token output is a deterministic first draft with limited contrast checks.
- Personas/journeys are bounded to supplied observations; no demographic inference.
- SUS/task metrics are calculated from supplied responses only.
- Strategy/market/PESTEL checks require caller-provided evidence; no live market data.
- Spec-to-repo generates a plan only; no tracker, git or PR side effects.
- UX copy scanning is heuristic quoted-string extraction, not a framework AST parser.
- CI for this batch must be inspected before calling stable.


## Claude-Skills native conversion — Batch 11: unified evidence research (2026-12-09)

Completed directly on `main`; no PR created.

### Changes
- `js/ai/native-skills/workflow-toolkit.js`: added `runEvidenceResearch()` with `dossier`, `literature-review`, and `combined` modes.
- `js/ai/skills-engine.js`: replaced the two duplicate registry entries with one `evidence-research-workbench`; retained `research-dossier` and `literature-review` as compatibility aliases.
- `tests/native-final-claude-skills-batch.test.mjs`: added coverage for one canonical registry entry, both aliases, combined execution and invalid-mode rejection.
- `data/ai/capability-catalog.json`: mapped both source Skills to the unified implementation.
- `docs/CLAUDE_SKILLS_INTEGRATION.md`: updated conversion counts and documented the merge.

### Conversion accounting
- Source Skills fully implemented or merged: **73/91**.
- Partial merges: **0/91**.
- Pending source Skills: **18/91**.
- The two legacy IDs remain callable and route to the unified workbench; they are not counted as separate registry entries.

### Validation
- Regression test added; workflow/CI result is pending at this checkpoint update.
- Do not claim the batch is CI-verified until the runtime workflow completes successfully.


## Claude-Skills — Batch 12: canonical duplicate-skill consolidation (2026-12-09)

- Chuẩn hóa 91 source Skills về **79 canonical native handler IDs**.
- Hợp nhất **12 nhóm** trùng mapping, gồm cả hai research source Skills vào `evidence-research-workbench`.
- Giữ lại toàn bộ 91 source records, source paths và provenance; hai ID research cũ vẫn được hỗ trợ qua alias và mode tương ứng.
- `capability-catalog.json` chỉ còn một native implementation row cho mỗi canonical ID.
- `claude-skills-index.json` ghi rõ 79 implementation, 91 source ports, 12 merge groups, 0 partial và 0 pending.
- Cập nhật `tests/moc-claude-skills-import.test.mjs` để khóa invariant số lượng và alias.
- Chưa xác nhận CI cho commit này tại thời điểm ghi checkpoint; cần đọc kết quả test workflow trước khi gọi batch ổn định.


### Batch 11 validation follow-up

Code and registry fixes:
- `4b94582bc1eb7e28139a01d4615dffe75ea461d6`: corrected the research-note source-line parser to inspect each line's text.
- `1015b1e177ae65fb3191b0b74a5ee445dbe124e4`: updated the registry-size contract after consolidating two definitions into one.
- `f04b957617af1a934fc6c581bc4a6ace443e8980`: latest source-code checkpoint for the research workbench and tests.

Validation for `f04b957617af1a934fc6c581bc4a6ace443e8980`:
- JavaScript syntax: **success**.
- Relative imports: **success**.
- Data validation: **success** — workflow run `48333910774`.
- Runtime regression suite: **not green**. The new unified research-workbench test and research-note tests pass; the remaining reported failures are two existing poem-reflection/orchestrator tests:
  - `tests/master-agent-dispatch.test.mjs:362`
  - `tests/moc-orchestrator-contract.test.mjs:128`
  These are outside this research-skill merge and were not modified in this batch.
- Browser E2E: pending at time of checkpoint — workflow run `48333910709`.
- GitHub Pages deployment for this run was cancelled by later pushes; do not claim deployment verification.

The merge itself is implemented and compatibility aliases are retained. Do not mark the entire repository/runtime suite green until the unrelated poem tests are repaired and all required workflows pass.


### CI verification — Claude-Skills Batch 12

Kết quả CI trên commit `f04b957617af1a934fc6c581bc4a6ace443e8980`:
- Browser E2E: **success**, run 353.
- Data validation: **success**, run 3118.
- Runtime regression: **849/851 passed**; còn 2 lỗi ở poem reflection và standalone poem analysis, là các lỗi orchestration đã tồn tại và không phát sinh từ batch hợp nhất Skills.
- JavaScript syntax và relative-import checks: hoàn tất.
- Deployment: bị hủy bởi concurrency; không tuyên bố deployment đã thành công.

Migration invariants đã được đối chiếu trên main: 91 source Skills, 79 canonical native IDs, 12 merge groups, 12 source mappings được hợp nhất, 0 partial, 0 pending; tập native IDs trong index khớp hoàn toàn catalog.


## Claude-Skills — Batch 13: duplicate source-path aliases (2026-12-09)

- Added 24 source-path aliases for the 12 duplicate groups in `js/ai/skills-engine.js`; each path resolves to its canonical native handler.
- Kept the two research workflows distinct through `dossier` and `literature-review` modes on `evidence-research-workbench`; retained legacy short aliases.
- Added regression coverage that checks every merge group and all 24 source paths against the canonical IDs.
- This adds compatibility routing, not 24 new handlers. The 79 canonical native handlers remain the implementation count.
- External skill loading and static source bundles remain disabled intentionally; the production runtime uses reviewed native JavaScript handlers only.
- GitHub Pages deployment and data validation for the code/test commit succeeded. Native runtime CI is still being checked; do not mark the full regression suite green until its final result is confirmed.


## Claude-Skills — Batch 14: full selected native-JS status reconciliation (2026-12-09)

- Verified the selected 91 source records map to 79 canonical native IDs, with all 79 IDs present in SkillEngine and all implementation paths resolving to JavaScript files.
- Corrected the one stale metadata record: `marketing/copy-editing` → `editorial-review` now reports `portStatus=complete` and `runtimeExecution=native-js`; the native `reviewEditorialText()` implementation already existed.
- Added an invariant regression covering all 91 source records, 79 IDs, JS implementation files, SkillEngine registration and an editorial-review smoke test.
- The earlier 73/91 + 18 pending note is historical; current index state is 91 implemented, 0 pending, 0 partial.
- 320 of the upstream 411 Skills remain excluded by the existing curated selection; this batch does not silently expand scope to those 320.
- Feature parity is not claimed for every upstream script/asset: each native handler's documented input, heuristic and no-browser/no-filesystem limitations remain in force. External Skill loading and Python execution remain disabled.
- Await CI for the new all-source invariant test before marking this batch regression-verified.

## Repository-wide path reconciliation — 2026-12-09

### Snapshot and scope
- Audited branch: `main`.
- Baseline code/manifest snapshot: `995b693bb1c8e6b266d27978fea081f887ff48d1`.
- Repository tree: 395 tracked files across 28 directories; Git tree response was not truncated.
- `docs/repository-file-map.json`: 395 file records, 830 static reference edges, 0 unresolved static references, 2 optional references.
- Compared the repository tree against the map: 0 tracked files missing from the map; 0 stale map entries.
- All 395 tracked files have `mocFootprint` metadata. This records architectural ownership/role; it does not mean every file imports or executes Mộc.

### Canonical path groups
- Web entry/PWA: `index.html`, `manifest.json`, `sw.js`, `VERSION`.
- UI/bootstrap: `js/main.js`, `js/render.js`, `js/router.js`, `js/ask-dao.js`.
- Mộc orchestration: `js/ai/moc-master.js`; capability registry: `js/ai/capabilities/index.js`.
- Native runtime/RAG: `js/runtime/moc-core.js`, `js/runtime/rag-engine.js`.
- Network/data access: `js/network/data-hub.js`, `js/network/bus.js`, `js/network/dictionary-db.js`, `js/network/index.js`.
- Search/offline: `js/search.js`, `js/offline.js`, `sw.js`.
- AI catalog and native Skills: `data/ai/`, `js/ai/skills-engine.js`, `js/ai/native-skills/`.
- Data/manifests: `data/`, `data/manifests/`; content records and data graph remain distinct from repository inventory.
- OM-0 research prototype: `experiments/om0/`; not the GitHub Pages backend.
- Tests/tools/docs: `tests/`, `tools/`, `docs/`.

### Findings and changes
- No broken or stale static repository paths were found in the committed repository map. Therefore no source path was renamed or rewritten merely to create changes.
- Updated `README.md` with the current canonical path index, repository counts, static-reference audit results, version distinction and path-change procedure.
- Full path inventory remains generated at `docs/repository-file-map.json`; instructions remain at `docs/repository-map-guide.md`.
- The separate data relationship graph remains `data/manifests/system-map.json`; do not merge it with the repository file map.
- Application version is read from `VERSION` (1.3.2). Data manifest versions are independent.

### CI evidence on baseline snapshot
- Validate Data: success — https://github.com/thandanh83-sys/van_hien/actions/runs/48348801836
- Deploy to GitHub Pages: success — https://github.com/thandanh83-sys/van_hien/actions/runs/48348801877
- Pages build and deployment: success — https://github.com/thandanh83-sys/van_hien/actions/runs/48348690892

### Documentation commit
- README path/index refresh: `bbf8c3b4dc30ffda903b906fe67f6bada4bb627c`.
- This documentation update does not change application code, data IDs, filenames, or runtime behavior.
- Next step: continue the remaining repository audit by reading unreviewed files and validating dynamic runtime paths. Do not mark the whole repository audit complete based on the static path scan alone.


## Completed batch: Mộc literary question matrix and input/output alignment

Code/test checkpoint:
- Test commit: `e177af949d66fcd983ebc8c1541539e766ffca75`.
- Test file: `tests/moc-question-matrix-100000.test.mjs`.
- Latest main after automated manifest update: `ce1ffb04e9d7bedd67f0714a246c338818e70a31`.

### Added verification

- 100,000 distinct Vietnamese literary question strings generated from 100 semantic templates × 1,000 IDs.
- All 100,000 pass the raw-input integrity guard.
- 10,000 stratified cases pass full SmartInputParser / InputUnderstanding checks, including exact preservation of the original text.
- 1,000 full `MocAI.dispatch` cases pass across greeting, reading-help, out-of-domain rejection, creative-boundary handling and emotional-share handling.
- 1,000 Native Mộc grounded-output cases compare the answer against a matching literary record and a distractor record. Assertions check the requested work title, evidence ID, metadata ID and absence of the unrelated title.
- The existing 11 specialist capability registry is validated.

### Test finding and correction

- First output-alignment run found that a distractor title sharing generic tokens with the question could also be retrieved. This was a test-fixture collision, not proof of an answer-generation defect.
- The fixture was changed to use a semantically unrelated distractor title and source text. The complete 1,000-case output-alignment test then passed.
- This verifies alignment against controlled fixtures. It does not establish factual correctness for all 100,000 questions or independently validate the entire literary corpus.

### Validation for test commit `e177af949d66fcd983ebc8c1541539e766ffca75`

- Runtime validation: **success**, 864/864 JavaScript tests passed; syntax/import checks, native model compile, native path-safety tests and CLI checks passed.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/48367207943
- Data validation: **success**.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/48367207951
- Deploy to GitHub Pages: **success**.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/48367207896
- Auto-update manifests: **success**.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/48367208196

### Scope note

- The 100,000-question matrix itself is literary-domain-only.
- The dispatch suite retains a small out-of-domain negative-control group, including mathematics, to verify that Mộc refuses unrelated subject requests instead of pretending to teach them. This is boundary testing, not a math capability.
- A separate audit is still required before claiming that every imported native skill is literary-only. The canonical specialist registry has 11 literary capabilities, while the shared Skill Engine also contains general workflow utilities and unrelated imported handlers. Do not describe the entire Skill Engine as literary-only until its public exposure and execution gates are reviewed.



## Completed batch: Mộc title resolution and literary analysis corrections — 2026-12-10

### Code changes on `main`

- `js/network/data-hub.js`: exact work-title/alias matches now take precedence; multiword contiguous title fragments are accepted only when they contain at least three tokens. This resolves abbreviated queries such as “Tiểu Đội Xe Không Kính” without allowing one-word collisions such as “Sông” → “Sóng”.
- `js/ai/capabilities/semantics.js`: title extraction now examines longer multiword spans (up to 12 tokens) before falling back to shorter tokens.
- `js/ai/smart-input-parser.js`: explicit analysis intent takes precedence over factoid words that happen to occur inside a work title.
- `js/ai/moc-master.js`: “của ai” is treated as an author question only when it occurs as a terminal question phrase (including common polite/teencode suffixes); work detail is merged into the analysis input; structured study-note HTML is not sent to poem-symbol extraction.
- `js/ai/capabilities/analysis.js`: prose and structured study-note records are analyzed from their own “Giá trị nội dung” and “Đặc điểm nghệ thuật” sections. Poem prosody/praise templates are not applied to these structured notes. Unknown work forms retain the previous composite-analysis path rather than being assumed to be prose.
- `tests/moc-100-real-answers.test.mjs`: every one of the 100 answers must cite the exact requested work ID; genre answers must match that work's genre metadata. Added explicit checks for the river essay summary/analysis and the shortened convoy-poem title/genre. The fixture prefers exact title matches before multiword fragments.

### Actual 100-question retest

- Questions: **100** (25 works × author, summary, analysis and genre).
- Nonempty answers: **100/100**; empty: **0**.
- Source counts: `local-data` **75**, `master-pipeline` **25**, `agent-guided-search` **0**.
- Confirmed fixes:
  - Questions 81–84 now resolve to **Ai Đã Đặt Tên Cho Dòng Sông?**, not **Sóng**.
  - Question 82 returns the river-essay summary, not author metadata.
  - Question 83 returns the prose analysis from the work's content/artistic sections.
  - Questions 87–88 resolve to **Bài Thơ Về Tiểu Đội Xe Không Kính**; the analysis uses its structured content/artistic notes and the genre answer is **Thơ tự do**.
  - Structured HTML headings are no longer treated as poem lines or symbolic evidence.
- Full actual answers and evidence: `docs/MOC-100-REAL-QA-RESULTS.md`.
- Important limitation: exact work identity and genre are asserted by tests; the full semantic quality of every literary claim is not independently gold-graded.

### CI evidence — test commit `d2501c4001f21a861b0420e6225ab8fa037ae368`

- Validate Văn Hiến native runtime: **success**, 865/865 tests passed, 0 failed; JavaScript syntax/import checks, native model compilation, path-safety and CLI checks passed.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/48500778351
- Validate Data: **success**.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/48500778279
- Deploy to GitHub Pages: **success**.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/48500778259
- Auto Update Manifests: **success**.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/48500778333

### Remaining work

- Add a human-reviewed gold-answer set for summaries and analyses; current tests establish routing/evidence/genre integrity, not full literary correctness.
- Continue reviewing prose analysis coverage for records that do not expose structured “II/III” sections.
- Keep the report's 100 actual answers synchronized whenever the test matrix or runtime behavior changes.

## Completed batch: canonical author IDs on attributed works — 2026-12-10

### Scope and data changes
- Added the authorId field to the 62 standalone, named-author works previously inventoried from data/data-tac-pham.json.
- Every added value points to an existing id in data/data-tac-gia.json; all 62 mappings were resolved by exact author-profile title/name correspondence.
- Kept each work's existing id, author display name, source references and other metadata unchanged.
- Did not assign IDs to folk/oral-tradition records, anonymous records, disputed/unverified attributions, collections or excerpts excluded from the requested inventory.
- Did not create duplicate author profiles. Existing author IDs are reused across all works by the same author.

### Runtime relationship changes
- js/network/data-hub.js: work-to-author graph resolution now prefers the explicit authorId foreign key; exact author-name matching remains only as a compatibility fallback for legacy works without authorId.
- Author-to-work graph lookup and getWorksByAuthor() now use authorId when present and retain name-based fallback only for legacy records.
- An invalid explicit authorId does not silently fall back to a matching display name.

### Regression coverage
- tests/data-hub-rag-search.test.mjs: added a contract proving explicit authorId takes precedence over display-name matches in both graph directions and author-work lookup.

### Validation status
- JSON parse and mapping audit: success — 62 works contain authorId; all 62 IDs use existing tac-gia-* author records; no missing author-profile mapping was found.
- JavaScript regression workflow: pending at this checkpoint. Do not mark this batch test-verified until the workflow result is inspected.



## Data architecture migration — hierarchical catalog/detail split

Updated: 2026-12-10
Repository: `thandanh83-sys/van_hien`
Branch: `main`

### Changes committed

- `bf1efd4db24f3701f3e85d1447c153c99a21c6f2` — split four catalog files from their detailed records and add 41 JavaScript genre modules.
- `13f81bd9d32ad4e032b316d5059df2c7dad4aea7` — correct catalog detail URL resolution for paths already prefixed with `data/`.

### Current catalog contracts

- `data/data-the-loai.json`: 17 records with `id`, `name`, `file`.
- `data/data-tu-dien-the-loai.json`: 24 records with `id`, `name`, `parent`, `file`.
- `data/data-tac-pham.json`: 94 records with `id`, `title`, `file`, and optional `authorId`.
- `data/data-tac-gia.json`: 82 records with `id`, `title`, `file`.

### Detail layout

- Parent genre modules: `data/tac-pham/{genre}.js` (17 modules).
- Child genre modules: `data/tac-pham/{parent}/{subgenre}.js` (24 modules).
- Work details remain in nested JSON files under `data/tac-pham/{parent}/{subgenre}/` (94 files).
- Author details remain in `data/tac-gia/{author-id}.json` (82 files).
- Unverified and classification records remain separate under `data/tac-pham/cho-xac-minh/` and `data/tac-pham/phan-loai/`.

### Runtime integration

- `js/main.js` now hydrates work and author catalog entries from their `file` paths.
- Genre details are loaded from their JavaScript modules; category labels remain available to the UI.
- `js/network/data-hub.js` resolves detail URLs from each catalogue record's `file` field.
- `js/config.js` now exposes `GENRE_CATEGORIES`.
- `tools/build_data_map.py` supports the array-based category catalogue.

### Structural verification

At branch head `13f81bd9d32ad4e032b316d5059df2c7dad4aea7`:
- 17/17 parent modules exist.
- 24/24 child modules exist.
- 94/94 work detail paths exist.
- 82/82 author detail paths exist.
- No missing file paths were found in the four catalogues.

### Remaining validation

- The legacy `tools/validate_data.py` schema still expected detailed metadata inside catalogues. This is being migrated to validate the new ID/path catalogues and load detailed JSON/JS records.
- GitHub Actions for runtime validation, data validation, manifest regeneration and browser E2E were queued/pending at the time of this checkpoint. Do not mark this migration runtime-verified until those workflows complete successfully.
- Verify that all fields previously stored only in the old work/author catalogues are available from the individual detail files; if a field is absent from a detail file and is still required by Mộc, migrate that field into the detail file before removing it from the catalogue.


## Author–work catalogue reconciliation — 2026-12-10

### Canonical inventory on `main`
- `data/data-tac-pham.json`: **94** work/collection records.
- `data/data-tac-gia.json`: **82** author/collective profiles.
- Every catalogue record has exactly one resolvable relationship:
  - `authorId`: **64** confirmed single-author records.
  - `collectiveAuthorId`: **23** collective, co-authored or oral-tradition records.
  - `traditionalAttributionId`: **3** disputed traditional attributions.
  - `attributionCandidateId`: **1** unverified attribution candidate.
  - `authorSubjectId`: **3** author-focused collection records.
- All 94 relationship IDs resolve to an existing profile. No catalogue record is missing a relation or points to an unknown profile.

### Reverse author-profile audit
- Checked all **58** profiles referenced by at least one of the 94 catalogue records.
- All 58 profiles' `works`, `collectiveWorks`, `attributedWorks`, `unverifiedAttributions` and `collections` entries match the canonical catalogue exactly; no missing, stale or duplicate catalogue work IDs were found.
- The remaining **24** author profiles have no direct relationship to a record in the current 94-item work catalogue; their profile records are retained and are not assigned works by guesswork.
- Preserved bibliography items that exist only in an author profile and are not yet independent catalogue records, including Nguyễn Du's `Thánh Hiền Thi Tập`.

### Authorship safeguards
- Folk/oral works remain under the collective profile and retain `authorshipStatus: anonymous`.
- Co-authored/anthology records remain collective, not attributed to one editor or compiler without evidence.
- `Lưu Hương Ký`, `Nam Quốc Sơn Hà` and `Tây Du Ký` remain disputed traditional attributions, not confirmed author links.
- `Tuổi thơ thơ` remains an unverified candidate attribution to Tố Hữu, not a confirmed work.
- Three author-focused collections are linked through `authorSubjectId`; they are not misrepresented as single works authored under those collection titles.

### Regression coverage
- `tests/author-work-integrity.test.mjs` already validates one relation per work, resolvable author IDs, correct profile arrays and relation counters.
- Added an exact reverse-index invariant: every author profile's catalogue-derived relationship arrays must equal the canonical catalogue, with no missing, stale or duplicate IDs. Profile-only bibliography remains allowed and preserved.
- Manual GitHub content audit: **58/58** related author profiles matched exactly.
- CI for the audited baseline commit was queued/pending at the time of this checkpoint. Do not mark the new regression as CI-passed until the workflow for the follow-up commit completes.


## Batch: đối chiếu repository ThuNghiem (2026-12-11)

- Đã đối chiếu `thandanh83-sys/ThuNghiem` tại commit `cc106de8d3e5679214cad570b507f825b549a920` với `van_hien/main`.
- Nguồn là snapshot/thử nghiệm cùng hệ thống, không phải một mô-đun độc lập cần nhập nguyên repository.
- OM-0 model, preflight, training, worker, CLI, teacher prompts và test suite đã có trong Văn Hiến dưới `moc/native/om0/` và `tests/om0/`.
- Bản `moc/native/om0/assistant.mjs` của Văn Hiến mới hơn: tích hợp `MocAI.attachLocalModelRuntime()` / `MocAI.invokeLocalModel()`; giữ bản đích, không ghi đè bằng assistant nguồn cũ.
- `teacher_data_pipeline.py` và `requirements.txt` đã được điều chỉnh đường dẫn theo vị trí mới trong Văn Hiến; không chép đè.
- Dữ liệu tác phẩm ở nguồn đã được tổ chức lại trong đích; không sao chép các bản ghi gây trùng lặp hoặc làm mất trạng thái xác minh.
- CI nguồn tại commit trên: Validate Data, Deploy và Browser E2E thành công; Native Runtime thất bại ở bước JavaScript regression tests, các bước native tiếp theo bị bỏ qua. Chưa đủ log để kết luận nguyên nhân.
- Tạo báo cáo chi tiết tại `docs/THU_NGHIEM_INTEGRATION.md`.
- Kết luận: không có mã OM-0 mới cần nhập thêm; ưu tiên chạy lại CI trên `main` và xác minh checkpoint mô hình trước khi công nhận runtime sẵn sàng.

 
## Batch: rà soát toàn bộ nội dung ThuNghiem và tiếp nhận phần còn thiếu (2026-12-11)

- Phạm vi: inventory toàn bộ 398 tệp nguồn, đối chiếu 400 tệp đích theo đường dẫn/SHA-256; đọc các nhóm AI, capability, DataHub, RAG, OM-0, dữ liệu và test có thay đổi.
- Kết quả: 395 đường dẫn chung; 378 tệp giống byte-for-byte; 17 tệp khác nội dung; 3 tệp chỉ ở nguồn (package.json, server.js, metadata.json); 5 tệp chỉ ở đích.
- Các tệp dữ liệu tác giả/tác phẩm/thể loại/từ điển/lý thuyết/danh ngôn/lời bình/prompts trùng nội dung. Hai khác biệt thuộc manifests, không có hồ sơ tác giả/tác phẩm mới từ nguồn cần nhập.
- Mã Mộc ở Văn Hiến là phiên bản mở rộng ở các tệp lõi đã so sánh; không ghi đè bằng phiên bản snapshot cũ.
- Giá trị riêng còn thiếu được xác định: pipeline phân tích tác phẩm liên kết tối đa 3 tác phẩm cùng nhãn cam_xuc qua DataHub.getWorksByMood, loại tác phẩm hiện tại và đưa kết quả vào báo cáo/metadata.
- Đã tiếp nhận có chọn lọc vào js/ai/moc-master.js; thêm kiểm thử hợp đồng vào tests/moc-orchestrator-contract.test.mjs.
- Chưa kết luận kiểm thử đạt cho tới khi GitHub Actions trên commit mới hoàn tất. Báo cáo chi tiết: docs/THU_NGHIEM_INTEGRATION.md.

- Bổ sung phát hiện sâu: nguồn còn gọi KnowledgeCapability.findRelated (quan hệ theo tác giả đã xác minh, thể loại, cảm xúc, thời kỳ); capability đã tồn tại ở đích nhưng pipeline chưa sử dụng. Đã khôi phục như fallback khi không có kết quả cùng nhãn cảm xúc, chỉ hiển thị khi có metadata liên quan; ghi nguồn quan hệ vào capabilityInsights và bổ sung kiểm thử hợp đồng.


## Test-suite consolidation batch — 2026-12-11

### Reviewed scope

- Reviewed the Mộc live-answer suites, the catalog-wide answer suite, the 100,000-input matrix, and the 200+ Tìm kiếm + Hỏi Đạo scenario suite.
- Compared their stated purposes and core assertions rather than deleting tests based only on similar filenames.
- The all-catalog suite remains responsible for coverage of every author/work record and exact target evidence.
- The diverse-live suite remains responsible for broad question categories, repeat-dispatch stability, answer structure, and publication-quality gates.
- The 100,000-input suite remains responsible for input-integrity/parser stress, dispatch routing, and exact evidence-ID matching.
- The 200+ scenario suite remains responsible for end-to-end search/Q&A edge cases, including accentless input, typos, out-of-domain, ambiguity, disputed attribution, and multi-turn dialogue.

### Consolidation performed

- Reduced the legacy tests/moc-100-real-answers.test.mjs live dispatch loop from 1,000 repeated dispatches to 100 focused regression dispatches across the first 25 work titles.
- Preserved the source bank assertion that all 1,000 prompts are distinct, and retained its targeted checks for exact work evidence, work-genre metadata, prose-vs-poetry analysis, Sông Hương summary, Tiểu đội xe không kính routing, and Chí Phèo author resolution.
- Changed its generated report to MOC-100-REGRESSION-ANSWERS.json.
- Updated .github/workflows/validate-runtime.yml to upload the new focused regression artifact rather than expecting the removed MOC-1000-REAL-ANSWERS.json output.

### Commits

- ce73c5d943f9c44a468d0905f3ef5bcdcecf3dcb — focused 100-case Mộc regression suite.
- 7f1d5bdd67582ffda350ab3f492f742728c3311b — CI artifact path/name aligned with the focused regression report.
- Checkpoint documentation update is recorded in the commit containing this file.

### Validation and remaining review

- The repository runtime workflow executes every *.test.js, *.test.mjs, and *.test.cjs file under tests/; no package-level test script was assumed.
- CI for this consolidation has not yet been confirmed. Do not mark the batch as passed until the GitHub Actions run completes successfully.
- No other test file was deleted in this batch: the inspected 1,000-case suites and large scenario suites have distinct coverage responsibilities, while targeted legacy assertions were retained rather than discarded.


## Batch: đưa OM-0 thành tầng sinh ngôn ngữ của Mộc — 2026-12-11

### Tích hợp runtime
- `js/ai/moc-master.js`: khi một native model cục bộ được gắn qua cổng duy nhất `MocAI.attachLocalModelRuntime()`, `MocAI.dispatch()` chuyển câu hỏi, câu trả lời nền và tối đa 5 hồ sơ bằng chứng đã truy xuất cho OM-0 để diễn đạt lại.
- DataHub/RAG và các capability vẫn chịu trách nhiệm truy xuất, định danh và cung cấp bằng chứng; OM-0 không tự thay thế kho dữ liệu hoặc tự chọn tác phẩm.
- Không gọi OM-0 cho hội thoại xã giao, câu hỏi ngoài phạm vi, ranh giới sáng tác hoặc phản hồi không có hồ sơ bằng chứng.
- Nếu mô hình không sẵn sàng, lỗi, trả đầu ra rỗng hoặc vượt giới hạn, Mộc giữ câu trả lời nền của pipeline. Không gọi API AI bên ngoài và không thêm HTTP inference server.
- Giữ nguyên metadata bằng chứng để cổng kiểm chứng đầu ra tiếp tục kiểm tra liên kết ID.

### Kiểm thử
- Bổ sung kiểm thử cổng model cục bộ OM-0 qua `MocAI.invokeLocalModel()`.
- Cần chạy toàn bộ JavaScript regression và native OM-0 test suite trên commit mới; chưa tuyên bố chất lượng câu trả lời của checkpoint khi chưa có checkpoint đã huấn luyện và đánh giá độc lập.


## Batch: mở rộng toàn bộ bề mặt năng lực OM-0 cho Mộc — 2026-12-11

- `moc/native/om0/assistant.mjs`: thêm `OM0_CAPABILITIES` và `createOm0CapabilitySuite()`; native runtime cung cấp preflight, checkpoint inspection, training/resume, held-out evaluation, teacher generation, human review và teacher audit qua `runtime.om0`.
- Các thao tác quản trị chỉ được gọi tường minh từ native host; không tự kích hoạt huấn luyện từ câu chat. Script Python và tập đối số được cố định, không dùng shell, có timeout, giới hạn đầu ra và AbortSignal.
- Teacher generation tiếp tục tạo mẫu `pending`; review yêu cầu quyết định `approved/rejected` và danh tính người duyệt. Huấn luyện vẫn chịu kiểm tra manifest/provenance và corpus độc lập.
- `tests/om0/assistant.test.mjs`: kiểm thử danh mục năng lực, preflight exit-code/report, không shell và chặn tham số huấn luyện sai trước khi spawn.
- Chưa có bằng chứng rằng checkpoint OM-0 đã huấn luyện đạt chất lượng LLM; không được hiển thị “đã huấn luyện/đạt chuẩn” nếu chưa có checkpoint và báo cáo đánh giá độc lập.


## Batch: tách task entrypoint của các năng lực Mộc — 2026-12-11

- Tạo `js/ai/capabilities/tasks/` với 29 module task riêng; mỗi module chỉ công bố một `run()` cho đúng một task.
- Bổ sung `MocTaskRegistry`, `runMocTask()` và `getAllMocTaskIds()`; registry cũ 11 capability được giữ để tương thích trong giai đoạn chuyển đổi.
- Tách ba intent thi pháp trước đây cùng trỏ `explainSymbol`: `explain-symbol`, `explain-allusion`, `define-term` nay có method riêng và lọc loại mục từ tương ứng.
- Bổ sung kiểm thử danh mục 29 task, mỗi task có đúng một entrypoint, task không đăng ký bị từ chối và ba method thi pháp có mapping riêng.
- Giới hạn batch: các module task hiện là entrypoint độc lập gọi logic chuyên môn trong module legacy; chưa di chuyển toàn bộ thân thuật toán khỏi 11 module cũ. Cần tiếp tục tách phần implementation nội bộ và audit 81 native skills/OM-0 để bảo đảm từng hàm nội bộ cũng chỉ làm một nhiệm vụ.
- Chưa có kết quả chạy test/CI trong batch này; không đánh dấu pass trước khi Actions hoàn tất.

## Batch: sửa hợp đồng đối số của task wrapper — 2026-12-11

- Sửa `praise-work` và `open-depth`: đối số thứ hai từ dispatcher là request context, không còn bị hiểu nhầm thành tiêu đề tác phẩm. Tiêu đề chỉ lấy từ `activeEntity.name`, `workTitle` hoặc `title` trong context.
- Sửa `extract-symbols`: đối số thứ hai là context; giới hạn kết quả lấy từ `context.limit` và được chặn trong khoảng 1–50, mặc định 5.
- Bổ sung kiểm thử hợp đồng đối số cho ba wrapper trên.
- Các thay đổi đã được commit trực tiếp trên `main`: `f6fd6bf`, `9b2a007`, `c45e8aa`, `9ab659b`.
- Chưa có kết quả chạy test/CI xác nhận sau các commit này. Việc tách thân thuật toán trong 11 capability cũ và phân rã toàn bộ Python OM-0 vẫn chưa hoàn tất.


## Capability completion — Batch 1 (2026-12-11)

Repository: `thandanh83-sys/van_hien`; branch: `main`.

Finding:
- The foundational capability contract listed 12 IDs, while `SHARED_SKILLS` contained only 10 entries.
- `collaboration` was used where the canonical capability ID is `coordination`.
- The foundational capabilities `calculation` and `practical-execution` had no dedicated Shared Skill objective records.

Changes:
- Aligned `SHARED_SKILLS` to all 12 canonical `CAPABILITY_IDS`.
- Added dedicated calculation objectives: bounded arithmetic, no dynamic code execution, reject invalid/non-finite results.
- Added dedicated practical-execution objectives: prepare plans only; side effects remain behind host authorization and approval.
- Renamed the Shared Skill identifier `collaboration` to canonical `coordination`; collaboration behavior remains covered by its objectives.
- Added a regression test asserting exact set equality, non-empty objectives and complete profile coverage.

Commits:
- `3db95ddc76adb95932abea477e5e9301d6a74830` — align shared skills.
- `9a3d7c3a0d6bc3d7c3e601680e32fb9510b98fe8` — add regression coverage.

Validation:
- Source and test changes are committed.
- GitHub Actions result is not yet available at checkpoint creation. This batch is not marked fully validated until the workflow completes successfully.


## Capability completion — Batch 2 (2026-12-11)

Changes:
- Added a table-driven regression test that invokes every one of the 12 foundational capability entrypoints through `CapabilityEngine.runCapability()`.
- Covered domain expertise, synthesis, coordination, information management, communication, question answering, reading comprehension, calculation, presentation, language, evidence calibration and practical execution.
- Added a negative assertion for an unregistered capability.
- The tests use bounded in-memory fixtures; practical execution is asserted to prepare a plan only and does not perform side effects.

Commit:
- `da7d36b4f2153b9844c07146ac36afbb7b475b82` — cover all foundational capability entrypoints.

Validation:
- Test code is committed. GitHub Actions has not yet completed; this batch remains pending runtime CI.


## Capability completion — Batch 3 (2026-12-11)

Finding:
- The specialist capability registry validated module methods, while the separate task registry validated wrapper shape. Neither validator itself guaranteed that every declared capability method and every task route agreed in both directions.

Changes:
- Extended `MocCapabilityRegistry.validate()` to cross-check every capability method against its task route.
- Added reverse validation so no registered task can point to an undeclared or missing capability method.
- Added explicit `ok`, `totalTasks` and `invalidTasks` validation fields while preserving the existing `totalCapabilities`, `invalid` and `reasons` fields.
- Added regression coverage for all declared capability-to-task mappings.

Commits:
- `376f11d57facb31d5d02ad9d4e850a3ea6281f10` — cross-check capability and task routes.
- `f21652a2741ee2bb92b79602e89061566e44c7d8` — add route-integrity regression test.

Validation:
- Changes are committed directly to `main`.
- Runtime CI remains the acceptance gate; no passing result is claimed until the matching GitHub Actions run completes.


## Capability completion — Batch 4 (2026-12-11)

Changes:
- Strengthened `MocTaskRegistry.validate()` to reject invalid task contracts and reused handler functions.
- The registry now reports the number of unique task handlers.
- Extended the registry test to require one unique handler for each of the 29 registered tasks.

Commits:
- `3ce1421da6909361f0830b0bc30f00813bad0c1b` — enforce unique task handlers.
- `502bcee02d9704b5330074ae0c32f0c6a6a003ae` — test one-handler-per-task invariant.

Validation:
- Source and test changes committed directly to `main`.
- GitHub Actions validation remains pending; this batch is not marked accepted until the runtime workflow passes.


## Duplicate-task consolidation — Quick literary comment (2026-12-11)

Audit finding:
- `KhucTanThuongCapability.getQuickComment` and `GoiMoCapability.getQuickComment` both generated short metadata-based literary commentary for Fortune.
- Their presentation intent differed (praise vs. open-depth), but their task boundary was the same: one short comment from one work record.
- The previous task registry exposed two independent task IDs and two capability methods for this shared operation.

Consolidation:
- Added one canonical capability method: `LiteratureCapability.quickComment(work, { mode })`.
- Added one canonical task: `quick-literary-comment`.
- Preserved the two presentation modes: `praise` and `open-depth`.
- Converted `quick-praise` and `quick-open-depth` into compatibility aliases that resolve to the one canonical task.
- Updated Fortune to invoke the same capability twice with distinct modes and idempotency targets.
- Removed duplicate `getQuickComment` methods from `khuc-tan-thuong` and `goi-mo`.
- Removed the two obsolete task wrapper files.
- Updated capability registry and orchestrator tests, including alias resolution and one-handler invariants.

Canonical task count:
- Before: 29 registered tasks.
- After: 28 registered tasks.
- Legacy names remain callable as aliases; they are not separate registered capabilities or handlers.

Already-consolidated Native Skill alias groups (12):
1. `dependency-mapping` ← `engineering/agent-workflow-designer`, `project-management/execution/dependency-map`.
2. `ai-security-audit` ← `engineering/ai-security`, `engineering/skill-security-auditor`.
3. `design-system-audit` ← `engineering/design-auditor`, `markdown-html/design-system`.
4. `playwright-report-audit` ← `engineering/playwright-pro`, `engineering/qa-browser-automation`.
5. `prompt-governance-audit` ← `engineering/prompt-engineer-toolkit`, `engineering/prompt-governance`.
6. `test-quality-audit` ← `engineering/senior-qa`, `engineering/tdd-guide`.
7. `skill-package-audit` ← `engineering/skill-tester`, `engineering/write-a-skill`.
8. `interview-evidence-synthesis` ← `project-management/discovery/interview-synthesis`, `product-team/research-summarizer`.
9. `roadmap-communication` ← `project-management/execution/roadmap-communication`, `product-team/roadmap-communicator`.
10. `design-token-system` ← `product-team/design-system-lead`, `product-team/ui-design-system`.
11. `user-research-design` ← `product-team/product-designer`, `product-team/ux-researcher-designer`.
12. `evidence-research-workbench` ← `research-dossier`, `literature-review`, `research/dossier`, `research/litreview` (two explicit modes).

Not merged:
- `changelog-generation` and `release-notes`: different inputs and output contracts (commit-derived changelog vs. audience-specific notes).
- `agent-transcript-evaluation` and `agent-evaluation`: different evaluation evidence and scoring contracts.
- `code-review-precheck` and `pr-review-analysis`: static diff-pattern scan vs. dependency/blast-radius analysis.
These remain separate until a shared contract can preserve both behaviors without duplicating a task.

Commits:
- Quick-comment consolidation source commits: `bc20d43`, `ecc70e8`, `e10a45a`, `23d435b`, `92c0213`, `a62729e`.
- Regression tests: `31a38e4`, `61ae0e8`, plus alias assertion follow-up.
- Obsolete wrappers deleted in commits `e03cc72` and `05b9882`.

Validation:
- Code, task registry, aliases and tests are committed directly to `main`.
- Runtime CI must pass before this consolidation is considered fully accepted.


Follow-up hardening:
- Legacy task aliases now return a mode-bound wrapper from `MocTaskRegistry.getTaskInfo()`, so production `MocAI.invokeTask()` preserves the requested mode instead of silently falling back to the default.
- Alias task IDs remain distinct for request-ledger idempotency, while both resolve to the same canonical handler.
- Added an orchestrator-gateway regression test for `quick-open-depth`.
- Follow-up commits: `bdd7c18` (mode-bound alias dispatch), `daf5690` (canonical identity assertions), and the gateway test commit recorded below.


## Runtime CI data-trigger coverage — 2026-12-11

Finding:
- `.github/workflows/validate-runtime.yml` listed only selected data paths under `push.paths` and `pull_request.paths`. JSON data files at the `data/` root or in other data subfolders could change without triggering the native runtime regression suite.

Repair:
- Replaced the partial data-path allowlist in both event filters with `data/**`, while retaining the explicit JS, tests, tools, assets, service worker and HTML triggers.
- This ensures every tracked data change can trigger runtime validation; it does not certify the data contents or runtime behavior by itself.

Commit:
- `98c2cdc302bdff2c09f74cf2a7823674e2643b52` — `ci: validate runtime on every data change`.

Validation status:
- Workflow YAML and GitHub Actions execution have not yet been confirmed by a completed run for this commit. Do not claim CI success until its run finishes.


## Browser E2E queue deduplication — 2026-12-11

Finding:
- Browser E2E had no concurrency group. Repeated pushes to main could leave redundant browser runs competing for the same hosted-runner capacity.

Repair committed directly to main:
- `eff03e6b7a76`: add a ref-scoped concurrency group to Browser E2E and cancel superseded runs. The newest main-branch browser test remains the relevant run.

Validation:
- This is a workflow scheduling change only. It does not prove that GitHub has assigned a runner or that Mộc tests have passed. Check the newly triggered Browser E2E run and its answer-report artifact before claiming actual answers.

# CHECKPOINT — FULL-CAPABILITY DIAGNOSIS AND REPAIR BATCH (2026-12-31)

**Repository:** `thandanh83-sys/JadeVerse`  
**Branch:** `main`  
**Baseline inspected:** `88cdab92686763c79d94b91f429547f148c8c9e8`  
**Policy:** diagnosis before repair; no feature expansion; no fabricated benchmark labels.

## Verified before this repair batch

- `Validate Data` run `52965183456` and `Focused RAG and DataHub validation` run `52965226811` succeeded on the baseline SHA.
- Browser E2E run `52964930611` succeeded on code-equivalent commit `2af446d`: HTTP 200, zero page errors, zero console errors, zero accessibility violations; 29 accessibility passes and 2 incomplete checks.
- Mộc repository reflection showed 800/800 tracked components indexed/reflected, zero unreadable files, 1,279 graph nodes, 8,222 edges and zero dangling edges. The graph also surfaced 97 unresolved data-reference nodes; these remain an audit queue, not verified references.
- Full Local Agent runs `52964930690` and `52965126232` were still in progress at the Hugging Face benchmark step after 31 successful steps. Neither had produced a final benchmark report or deployable SQLite Store artifact at inspection time.
- The independent 1,000-case benchmark remains `planned_not_populated`; do not synthesize cases, labels or reviewer attestations.
- Live Pages E2E was skipped because its deployment prerequisite was not met. It is not a browser-runtime pass.

## Repairs in this batch

- Bounded Hugging Face query/evaluation samples use the streaming API with a fixed seed and bounded shuffle buffer. Full corpus and qrels remain exhaustive where retrieval evaluation requires them.
- MemoryBench uses a deterministic, balanced sample from each of its ten LOCOMO configurations instead of loading every test row before truncation.
- The benchmark runner writes atomic progress reports before and after each adapter and flushes per-adapter progress to CI logs. A timed-out run can retain its most recent completed benchmark checkpoint.
- Mộc Local Agent CI now has a 120-minute job ceiling, a 75-minute benchmark-step ceiling, and runs all discovered Python `test_*.py` suites and JavaScript `*.test.mjs` / `*.test.js` suites. Browser smoke remains a separate Playwright journey.

## Acceptance still open

1. Inspect the same-SHA full Local Agent result, per-adapter report, paired DataHub ablation and deployable SQLite Store artifact.
2. Inspect failures from the expanded Python and JavaScript suites and repair only reproducible causes.
3. Classify the 97 unresolved graph references by source and relationship; do not promote them to verified edges automatically.
4. Keep the independent human-reviewed 1,000-case benchmark open until real source-backed labels and reviewer attestations exist.
5. Keep live Pages E2E open until the repository owner enables/configures Pages and the exact deployed SHA is verified.
6. Preserve Store v1.2, DataHub mandatory ON, source provenance, rights policy and the no-external-AI/no-weight-training boundary.

**No acceptance score is claimed by this checkpoint.**

## Follow-up correction — full JavaScript test discovery (2026-12-31)

- Mộc Local Agent run `52969839965` failed at the new complete JavaScript test step before any unit test ran. The failure was shell syntax from an over-escaped grouped `find` expression; all later steps were skipped, so no Python, benchmark or Store result is implied.
- Corrected discovery to collect `*.test.mjs` and `*.test.js` with two separate null-delimited `find` commands, then pass the combined array to Node's test runner. This avoids shell grouping escapes and preserves filenames safely.
- The failure was in the workflow command introduced in this repair batch, not evidence of a Mộc runtime regression. The corrected workflow must rerun on a new exact `main` SHA before any full-suite conclusion.
- Data validation, focused RAG/DataHub and browser E2E statuses are tracked separately; the Pages deploy failure remains an account/site configuration gate.

# CHECKPOINT UPDATE — NATIVE RUNTIME, FULL TEST DISCOVERY AND PWA REPAIRS (2026-12-31)

**Current repair baseline before this update:** `7d076cb22e03a6bc05a0fb0949d84fcdef22b6ac`  
**Repair commits on main:** `ab7880c`, `19acf9c`, `1303e9a`, `ebd8ea7`, `83e16c8`.

## Verified diagnostics

- The first expanded JavaScript run executed 1,053 tests: 1,035 passed, 18 failed. The failures comprised real runtime-boundary defects and outdated test expectations; no failed test file was excluded.
- The findings were grouped into stale Service Worker version assertions, native evidence/right-to-export assumptions, disputed attribution hidden by collection classification, oversized input escaping as an exception, a stale capability-count assertion, contradictory runtime documentation, a Pages validation-trigger mismatch, and calculator identifier error classification.
- The first CI discovery command itself had a shell-escaping defect; it was corrected separately. That first attempt never ran product tests and is not counted as a product regression.
- Data validation and Native Runtime validation have passed on recent commits, but each later code change still requires a full same-SHA suite run.
- Live Pages E2E remains skipped because Pages is not enabled/configured by a repository administrator.

## Code repairs on main

1. HF query samples use deterministic streaming with a bounded shuffle buffer; full corpus/qrels remain exhaustive. MemoryBench samples evenly across its ten configs. The runner writes atomic per-adapter progress reports. Job and benchmark timeouts are bounded.
2. CI discovers all checked-in JavaScript tests and Python `test_*.py` suites; it now triggers on any `tests/**` change.
3. Disputed authorship is surfaced before collection labels. Traditional attribution, attribution notes and source references remain metadata, not quotable source text.
4. Native parse/analyze APIs return structured rejection for inputs over 5,000 Unicode code points.
5. Calculator variable validation blocks dangerous runtime names and distinguishes unknown identifiers from malformed expressions.
6. Service Worker cache version and page registration URL are synchronized at `0.0.16`.
7. Pages deployment is gated on a successful completed Native Runtime validation and checks out the exact validated SHA.
8. Runtime documentation now describes the canonical model-free request path; OM-0 remains isolated research/compatibility code, not production inference.

## Test contract adjustments

- Fixtures requiring full text explicitly set an exportable rights status. Unknown/restricted text remains fail-closed.
- Citation IDs are asserted in metadata/evidence IDs, not injected into user-facing answer prose.
- Disputed attribution is asserted through provenance metadata, not exported as source quotation.
- Test changes preserve the underlying rights, evidence and attribution safeguards.

## Acceptance gates still open

1. Re-run complete Python and JavaScript suites on latest main and inspect every remaining failure.
2. Complete the full Local Agent path: real HF benchmark adapters, paired DataHub ablation, Nguyễn Trãi retrieval smoke, SQLite Store integrity and uploaded deployable artifact.
3. Inspect live benchmark outputs and progress checkpoints; partial report or timeout is not a pass.
4. Review 97 unresolved graph-reference entries by source/relationship; do not auto-verify category conflicts or non-verified authorship.
5. The independent 1,000-case human-reviewed retrieval benchmark remains unpopulated; do not fabricate cases, labels or reviewer attestations.
6. Live Pages verification requires administrator-side Pages enablement, deployment and exact-SHA browser verification.
7. Cross-runtime ranking parity and independent security review remain uncertified.

**This checkpoint records repairs and evidence; it does not claim whole-repository acceptance.**

# CHECKPOINT — FULL REPAIR STATUS (2026-12-31)

Current main SHA: 92c1a45797e5ea78ec6e04211b15f0dfed2bcdc4
Application-code baseline tested by Full Mộc: 9c0c037f10703ef5d446c5916648af7dc7b85f0f
Main-only change after that baseline: docs/repository-file-map.json generated by Auto Update Manifests; no application code changes.

## Verified on the tested code baseline

- Complete JavaScript unit suite: success.
- Complete Python unittest suite, including OM-0 protocol tests: success.
- Python syntax: success.
- Mộc architecture audit tests: success.
- Full repository-body synchronization: success.
- Repository body accounting/reflection: success.
- Data ingestion and provenance/path integrity: success.
- Read-only source inventory reconciliation: success.
- Full catalogue/author/genre/content-reference validation: success.
- Typed graph integrity audit: success.
- Unverified graph edges exported for human review: success.
- Human graph review ledger contract: success.
- Feedback-store integrity: success.
- Source-attribution conflict audit: success.
- Chinh Phụ Ngâm source/candidate diagnostic: success.
- Repository-wide internal file indexing: success.
- Labelled retrieval benchmark: success.
- Hugging Face benchmark-adapter tests: success.
- Optional dataset reader installation: success.

Full Local Agent run: https://github.com/thandanh83-sys/JadeVerse/actions/runs/52972706525. At the latest inspection it had passed 31 steps and was running the pinned Hugging Face retrieval benchmarks in isolated temporary stores. The paired DataHub ablation, final Nguyễn Trãi retrieval smoke, full SQLite Store build and upload had not yet run. No result is claimed for those steps.

Latest main validation:
- Validate Data: https://github.com/thandanh83-sys/JadeVerse/actions/runs/52972765065 — success on 92c1a45.
- Native Runtime validation: https://github.com/thandanh83-sys/JadeVerse/actions/runs/52972816149 — success on 92c1a45.
- Browser E2E: https://github.com/thandanh83-sys/JadeVerse/actions/runs/52972327083 — success on application-code-equivalent 9aa743d.
- Live Pages E2E remains skipped because Pages is not enabled/configured.
- Pages deployment: https://github.com/thandanh83-sys/JadeVerse/actions/runs/52972360983 successfully prepared 439 curated frontend files but failed at Configure GitHub Pages with Get Pages site failed / Not Found. The connected repository permission is push but not admin; this setting requires an administrator.

## Fixes on main during this repair cycle

1. HF benchmark bounded query sampling uses deterministic streaming and a bounded shuffle buffer; full corpus and qrels remain exhaustive. MemoryBench samples evenly across ten configurations. The runner saves atomic per-adapter progress snapshots.
2. The complete CI suite discovers all checked-in .test.mjs, .test.js and Python test_*.py files; the workflow runs on any tests/** change and has bounded job/benchmark timeouts.
3. Disputed authorship takes precedence over generic collection classification in work lookup, character synthesis and NativeMocCore evidence. Traditional attribution remains explicitly qualified, never asserted as a confirmed author.
4. NativeMocCore citation IDs remain in metadata/evidence IDs; tests no longer expect IDs to be injected into prose. Rights-gated text stays fail-closed.
5. Oversized Native input returns a structured rejection; calculator input blocks dangerous variable names and reports unknown names explicitly.
6. Service Worker cache version is synchronized with page registration; fallback assets now contain the three JS Core runtime assets present in the static manifest.
7. Pages deployment is gated on successful Native Runtime validation and targets the exact validated SHA.
8. OM-0 worker startup handles an absent checkpoint explicitly, reports model_ready false, and refuses generation without a model. OM-0 remains an isolated prototype, not a production runtime.
9. Runtime documentation was corrected to describe the canonical model-free Native JavaScript + DataHub execution path.

## Open acceptance gates — do not mark complete

1. Complete the live HF benchmark run and inspect every adapter report, not just workflow exit status.
2. Complete paired DataHub ablation, Nguyễn Trãi retrieval smoke, and full deployable SQLite Store integrity/artifact checks.
3. Confirm the full Local Agent workflow on the current documentation-updated main SHA.
4. Classify the 97 unresolved graph-reference nodes by source and relation. Do not automatically promote unresolved, disputed or unreviewed links.
5. Keep the independently human-reviewed 1,000-case retrieval benchmark open while its fixture is planned_not_populated. Do not manufacture relevance labels or reviewer attestations.
6. Live Pages E2E requires repository-admin enablement/configuration of GitHub Pages, followed by deployment and exact-SHA browser validation.
7. Cross-runtime JavaScript/Python ranking parity and independent security review remain uncertified.

Conclusion: broad runtime, Python/JavaScript test, repository ingestion and data-integrity gates now pass on the tested code baseline. The complete HF/ablation/SQLite deployment path and external Pages configuration remain unverified. This is not whole-repository acceptance.


## 2026-12-31 follow-up — benchmark and episodic-retrieval repairs

This addendum supersedes earlier checkpoint statements about the HF bounded-sampling and MemoryBench adapter behavior. Tested code is on `main`; current repository HEAD at the time of this update is `f09449f989c7117b7d5ef8149d5d23fef0ae62cc`. The immediately preceding application commits are:

- `b3f84a94bbcac81bc9708435734ca70ef56e52df`, `68192b0026e5b1149f60c75654e7539456fa3208`, `a6402779359cac73142371aff99c960d39a223ab`: replace finite-buffer query sampling with deterministic full-stream reservoir sampling; select BEIR/FastViLR queries from positive qrels whose corpus IDs exist; add regression coverage for late-split labels.
- `54cd6138a06fb8ef7c11139c6cf58cdb56ba010e`, `94135c4949ff92d965057ec71227658dd5b23b27`, `ef2a729cd52662eb060403f894d06187ccf17381`, `6d4d759092b7e9a362113f82b2965fe3074586b4`: load LOCOMO conversations from the benchmark's pinned `corpus/Locomo-N.jsonl` files (not the question-only `input_prompt`); parse session records, preserve dialogue IDs and sort sessions numerically.
- `2b56b79d28ca7f6b7b7f2a8f51281e4cefb5def3`, `d605f5fc329ae90452f0c1c28097037a70444dab`: expand the bounded conversation retrieval scan from the latest 100 turns to 1,000 while retaining the five-result cap and existing ranking; add a regression for a relevant older turn.
- `f09449f989c7117b7d5ef8149d5d23fef0ae62cc`: autogenerated repository-file map only; no application-code change.

### Newly verified

- Complete JavaScript unit-test suite: success.
- Complete Python unittest suite, including the new HF sampling, MemoryBench corpus parsing and old-conversation retrieval regressions: success.
- Python syntax, architecture audit, repository-body synchronization/reflection: success.
- Full data ingestion, source/path integrity, catalogue/content-reference validation, typed graph integrity, attribution conflict audit, Chinh Phụ Ngâm diagnostic and repository-wide internal file indexing: success.
- Labelled retrieval benchmark preflight: success.
- Hugging Face adapter unit tests: success.
- Optional Hugging Face dataset-reader installation: success.
- Validate Data on `f09449f989c7117b7d5ef8149d5d23fef0ae62cc`: https://github.com/thandanh83-sys/JadeVerse/actions/runs/52979528316 — success.
- Native Runtime validation on `f09449f989c7117b7d5ef8149d5d23fef0ae62cc`: https://github.com/thandanh83-sys/JadeVerse/actions/runs/52979573525 — success.
- Browser E2E: https://github.com/thandanh83-sys/JadeVerse/actions/runs/52979433380 — success on `d605f5fc329ae90452f0c1c28097037a70444dab`; later commits in this sequence affect only benchmark adapters and the bounded conversation scan, not browser UI assets.
- Live Pages E2E on `f09449f989c7117b7d5ef8149d5d23fef0ae62cc`: skipped because the Pages site is not enabled/configured.

### In progress — do not mark complete

Full Local Agent workflow: https://github.com/thandanh83-sys/JadeVerse/actions/runs/52979471841 (tested code SHA `6d4d759092b7e9a362113f82b2965fe3074586b4`; current `f09449f989c7117b7d5ef8149d5d23fef0ae62cc` adds only the generated repository-file map). Steps 1–31 succeeded. Step 32, the pinned full Hugging Face retrieval benchmark, is in progress. Paired DataHub ablation, Nguyễn Trãi retrieval smoke, and the full SQLite Store build/integrity/upload are pending. No post-fix benchmark metrics are asserted until the report artifact is inspected.

### Remaining hard gates

1. The 97 unresolved graph references remain fail-closed: 94 authorship uncertainties (including anonymous, disputed, co-authored and unverified cases) and three content-category conflicts. Do not invent author links or force category changes without source/schema review.
2. The independent 1,000-case human-labelled retrieval benchmark remains `planned_not_populated`; no synthetic labels or reviewer approvals are acceptable.
3. GitHub Pages deployment still fails at site configuration (latest failure: https://github.com/thandanh83-sys/JadeVerse/actions/runs/52979487903). Two connected GitHub identities were checked: repository owner `thandanh83-sys` has `admin:true`; collaborator `thandanh215-sourse` has `push:true` and `admin:false`. The available GitHub connector exposes repository/file/commit/ref operations but no Pages-site create/update action, and its fetch route does not expose the Pages settings endpoint. This session therefore cannot change that setting through the available tools. The owner/admin must enable/configure Pages in repository Settings > Pages, then rerun deployment and live E2E.
4. Cross-runtime ranking parity and independent security review remain uncertified.

Conclusion: the diagnosed benchmark-sampling, MemoryBench corpus-loading and bounded-history retrieval defects have code fixes and regression coverage, and their full unit suite passed. The full HF benchmark, paired ablation and deployable SQLite Store are still acceptance gates. This repository is not yet whole-system accepted.
