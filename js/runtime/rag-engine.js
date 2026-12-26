/**
 * RAG ENGINE — truy xuất bằng DataHub, tổng hợp bằng Native Mộc Core.
 * Không tải mô hình, không dùng Web Worker suy luận và không gọi dịch vụ AI ngoài.
 */
import { DataHub } from '../network/data-hub.js';
import { SmartInputParser } from '../ai/smart-input-parser.js';
import { getNativeMocCore } from './moc-core.js';
import { AgenticRagPlanner } from './agentic-rag.js';
import { stripHtml } from '../utils.js';
import { resolveRightsStatus } from './rights-policy.js';
import { LocalAgentClient } from './local-agent-client.js';

export function buildEvidenceContract(records = [], status = 'available') {
 const rows = Array.isArray(records) ? records : [];
 const items = rows.filter(row => row && typeof row.id === 'string' && row.id.trim()).map(row => {
  const data = row.data && typeof row.data === 'object' && !Array.isArray(row.data) ? row.data : {};
  const refs = data.sourceReferences || row.sourceReferences;
  const sourceReferences = Array.isArray(refs) ? [...new Set(refs.filter(value => typeof value === 'string' && value.startsWith('https://') && !value.includes(' ')))].slice(0, 10) : [];
  const contentAvailable = typeof row.content === 'string' && Boolean(row.content.trim());
  const rawStatus = [row.sourceStatus, row.source_status, row.recordStatus, row.contentReferenceStatus, row.textStatus, row.referenceStatus, data.sourceStatus, data.source_status, data.recordStatus, data.externalTextStatus, data.contentReferenceStatus, data.textStatus].filter(value => typeof value === 'string').join(' ').toLowerCase();
  const sourceStatus = /copyright[_-]restricted/.test(rawStatus) ? 'restricted'
   : /catalog[_-]reference[_-]only/.test(rawStatus) ? 'metadata_only'
   : (/(complete|incomplete|verified|unverified|transcribed)/.test(rawStatus) ? 'available' : 'unknown');
  const rightsNote = row.rightsNote || row.rights_note || data.rightsNote || data.rights_note || data.license || null;
  const rightsStatus = resolveRightsStatus(row, data);
  const sourceId = row.sourceId || data.id || row.id;
  const sourcePath = row.sourcePath || data.file || data.sourcePath || data.source_path || null;
  const repositoryPath = row.repositoryPath || data.repositoryPath || data.repository_path || null;
  const identityStatus = row.identityStatus || data.identityStatus || data.identity_status || 'unverified';
  const contentReferenceStatus = row.contentReferenceStatus || data.contentReferenceStatus || data.content_reference_status || 'unknown';
  const contentSourcePath = row.contentSourcePath || null;
  const contentVerified = contentAvailable && identityStatus === 'verified'
   && String(contentReferenceStatus).toLowerCase() === 'verified'
   && Boolean(contentSourcePath) && row.contentSourceType === 'original-text';
  const contentStatus = contentVerified ? 'original_text_verified'
   : (contentAvailable ? 'available_unverified' : (data.excerpt ? 'excerpt_only' : 'missing'));
  const provenance = {
   source_id: sourceId,
   source_path: sourcePath,
   repository_path: repositoryPath,
   content_source_path: contentSourcePath,
   content_source_type: row.contentSourceType || null
  };
  return {
   source_store: 'datahub',
   canonical_id: row.id,
   source_id: sourceId,
   source_path: sourcePath,
   repository_path: repositoryPath,
   evidence_lane: 'literary_evidence',
   identity_status: identityStatus,
   source_status: sourceStatus,
   content_status: contentStatus,
   rights_status: rightsStatus,
   rights_note: rightsNote,
   reference_status: row.referenceStatus || data.referenceStatus || 'unknown',
   content_reference_status: contentReferenceStatus,
   content_available: contentAvailable,
   content_verified: contentVerified,
   content_source_path: contentSourcePath,
   source_references: sourceReferences,
   provenance,
   // Compatibility aliases for existing v1 consumers.
   id: row.id, sourceId, sourcePath, repositoryPath, identityStatus,
   referenceStatus: row.referenceStatus || data.referenceStatus || 'unknown',
   contentReferenceStatus, contentAvailable, contentVerified,
   contentSourcePath, sourceReferences
  };
 });
 const selectedIds = Object.freeze(items.map(item => item.canonical_id));
 return Object.freeze({
  version: 'moc.evidence.v2',
  status: ['available','empty','degraded'].includes(status) ? status : 'degraded',
  selected_ids: selectedIds,
  items: Object.freeze(items.map(item => Object.freeze(item))),
  selectedIds
 });
}


function contractEntity(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const id = typeof value.id === 'string' && value.id.length <= 500 ? value.id : null;
    const rawName = value.name ?? value.title;
    const name = typeof rawName === 'string' && rawName.length <= 500 ? rawName : null;
    const rawType = value.type ?? value.group;
    const type = typeof rawType === 'string' && rawType.length <= 64 ? rawType : null;
    return id || name ? { id, name, type } : null;
}

function contractEntityKey(entity) {
    if (entity.id) return 'id:' + entity.id;
    return 'name:' + (entity.name || '').toLocaleLowerCase('vi');
}

/**
 * Extend the canonical request envelope with referent metadata from the
 * conversation resolver. Context entities locate a referent only; they are
 * never promoted to literary evidence by this transport adapter.
 */
export function buildLocalAgentInputContract(parsedInput, context = {}) {
    const source = context?.requestContract || parsedInput?.requestContract;
    if (!source || typeof source !== 'object' || Array.isArray(source)
        || source.version !== 'moc.input.v2'
        || typeof source.original_query !== 'string'
        || typeof source.retrieval_query !== 'string'
        || Array.from(source.original_query).length > 5000) return null;

    const collect = (values, seed = []) => {
        const result = [];
        const seen = new Set();
        for (const value of [...seed, ...(Array.isArray(values) ? values : [])]) {
            const entity = contractEntity(value);
            if (!entity) continue;
            const key = contractEntityKey(entity);
            if (seen.has(key)) continue;
            seen.add(key);
            result.push(entity);
            if (result.length >= 64) break;
        }
        return result;
    };

    const currentEntities = collect(context?.inputEntities, Array.isArray(source.entities) ? source.entities : []);
    const ambiguous = context?.inputAmbiguity?.detected === true
        || context?.inputReference?.ambiguous === true;
    const target = ambiguous ? null : contractEntity(context?.targetEntity);
    const contextEntities = collect(
        [
            ...(Array.isArray(context?.entities) ? context.entities : []),
            ...(target ? [target] : [])
        ],
        Array.isArray(source.context_entities) ? source.context_entities : []
    );
    const targetName = target?.name || '';
    let retrievalQuery = source.retrieval_query.trim() || source.original_query.trim();
    if (targetName && !retrievalQuery.toLocaleLowerCase('vi').includes(targetName.toLocaleLowerCase('vi'))) {
        retrievalQuery = (targetName + ' ' + retrievalQuery).trim();
    }
    if (Array.from(retrievalQuery).length > 5000) return null;

    const variants = [...new Set([
        ...(Array.isArray(source.query_variants) ? source.query_variants : []),
        ...(targetName ? [retrievalQuery] : [])
    ].filter(value => typeof value === 'string' && value.trim() && value.length <= 1000))].slice(0, 8);
    const excludeIds = [...new Set([
        ...(Array.isArray(source.exclude_ids) ? source.exclude_ids : []),
        ...(Array.isArray(context?.exclude_ids) ? context.exclude_ids : []),
        ...(Array.isArray(context?.excludeIds) ? context.excludeIds : [])
    ].filter(value => typeof value === 'string' && value.trim() && value.length <= 500))].slice(0, 128);

    return {
        ...source,
        entities: currentEntities,
        context_entities: contextEntities,
        retrieval_query: retrievalQuery,
        subject_query: retrievalQuery,
        query_variants: variants,
        exclude_ids: excludeIds,
        retrievalQuery,
        queryVariants: variants
    };
}


export class RagEngine {
    constructor() {
        this.moc = getNativeMocCore();
    }

    static isQuestion(input, parsedInput = null) {
        const text = String(input || '').trim();
        if (!text) return false;
        const opening = /^(?:xin\s+chào|xin\s+chao|chào|chao|hello|hi|cảm\s+ơn|cam\s+on|thank)(?=$|[\s,!.?;:…])/i.test(text);
        if (opening) return true;
        // Mộc has already parsed this request before deciding whether it belongs
        // to RAG. Reuse that result to keep routing consistent and avoid parsing twice.
        const parsed = parsedInput && typeof parsedInput === 'object'
            && !Array.isArray(parsedInput) && typeof parsedInput.intent === 'string'
            ? parsedInput
            : SmartInputParser.parse(text);
        const specialist = new Set([
            'find-works-by-era', 'find-authors-by-era', 'get-historical-context',
            'translate-work', 'get-character-info', 'fortune'
        ]);
        if (parsed.isFactoid || parsed.isDeepQuery || specialist.has(parsed.intent)) return false;
        return parsed.intent !== 'search';
    }

    cleanText(value) {
        return stripHtml(typeof value === 'string' ? value : '');
    }

    async retrieve(question, { signal, invokeCapability, requestContext, queryVariants = [], plan = null } = {}) {
        if (signal?.aborted) throw Object.assign(new Error('RAG request was aborted.'), { name: 'AbortError' });

        // Production calls are delegated back to Mộc's one invocation gateway.
        // Direct DataHub access remains only as a compatibility path for isolated
        // consumers/tests that instantiate RagEngine without the Mộc adapter.
        const invokeDataHub = (method, args, target) => typeof invokeCapability === 'function'
            ? invokeCapability('system:data-hub', method, args, { requestContext, target })
            : DataHub[method](...args);

        // A failed retrieval is not equivalent to a successful search with
        // zero matches. Let ask() classify infrastructure failures separately.
        const searchOptions = typeof invokeCapability === 'function'
            ? { requestContext, ...(signal ? { signal } : {}) }
            : (signal ? { signal } : {});
        // Prefer a uniquely resolved catalogue entity embedded in the
        // natural-language question; do not let generic tokens select another work.
        const datahubFailures = [];
        let resolved = null;
        try {
            // A repository path is an exact source locator and must be checked
            // before title/author matching or broad ranked search.
            resolved = await invokeDataHub('resolveIdFromPath', [question], question);
        } catch (error) {
            if (signal?.aborted || error?.name === 'AbortError') throw error;
            datahubFailures.push({ method: 'resolveIdFromPath', critical: false, message: error?.message || 'DataHub path resolution failed.' });
            resolved = null;
        }
        if (!resolved?.id) {
            try {
                // Exact entity resolution protects a named work/author from
                // being replaced by unrelated high-ranking search candidates.
                resolved = await invokeDataHub('resolveIdFromQuery', [question], question);
            } catch (error) {
                if (signal?.aborted || error?.name === 'AbortError') throw error;
                datahubFailures.push({ method: 'resolveIdFromQuery', critical: false, message: error?.message || 'DataHub entity resolution failed.' });
                resolved = null;
            }
        }
        if (signal?.aborted) {
            throw Object.assign(new Error('RAG request was aborted.'), { name: 'AbortError' });
        }
        let found = [];
        if (resolved?.id && resolved?.group) {
            const metadata = await invokeDataHub('getMetadata', [resolved.id], resolved.id);
            if (metadata?.data && typeof metadata.data === 'object') {
                const resolvedTitle = metadata.data.title || metadata.data.name || '';
                // Preserve the uniquely resolved catalogue entity as the turn's
                // focal entity so Memory can resolve later pronouns even when
                // the final evidence pack also contains related records.
                if (requestContext && typeof requestContext === 'object' && !requestContext.activeEntity) {
                    requestContext.activeEntity = {
                        id: resolved.id,
                        group: resolved.group,
                        name: resolvedTitle,
                        title: resolvedTitle
                    };
                }
                found = [{
                    id: resolved.id,
                    title: resolvedTitle,
                    author: metadata.data.author || '',
                    type: resolved.group,
                    data: metadata.data,
                    matchedPath: resolved.matchedPath || '',
                    pathKind: resolved.pathKind || '',
                    sourcePath: metadata.data.file || metadata.data.sourcePath || metadata.data.source_path || '',
                    contentPath: metadata.data.contentFile || metadata.data.contentPath || metadata.data.content_path || '',
                    metadataPath: metadata.data.metadataFile || metadata.data.metadataPath || metadata.data.metadata_path || ''
                }];
            }
        }
        if (!found.length) {
            // Multi-query retrieval uses only grounded variants supplied by the
            // conversation resolver (original wording and an explicitly resolved
            // entity name). The original query always runs first.
            const variants = Array.isArray(queryVariants) ? queryVariants : [];
            const searchQueries = [...new Set([question, ...variants]
                .filter(value => typeof value === 'string')
                .map(value => value.trim())
                .filter(Boolean))].slice(0, plan?.limits?.maxSearchQueries || 3);
            const byId = new Map();
            for (const searchQuery of searchQueries) {
                if (signal?.aborted) {
                    throw Object.assign(new Error('RAG request was aborted.'), { name: 'AbortError' });
                }
                const response = await invokeDataHub('search', [searchQuery, searchOptions], searchQuery);
                if (!Array.isArray(response)) continue;
                for (const record of response) {
                    if (!record || typeof record !== 'object' || Array.isArray(record)
                        || typeof record.id !== 'string' || !record.id.trim()) continue;
                    if (!byId.has(record.id)) byId.set(record.id, record);
                    else byId.set(record.id, { ...byId.get(record.id), ...record });
                }
            }
            found = [...byId.values()];
        }

        const candidates = found.filter(record =>
            record && typeof record === 'object' && !Array.isArray(record)
            && typeof record.id === 'string' && record.id.trim()
        ).slice(0, plan?.limits?.maxPrimaryRecords || 8);

        const hydrateRecord = async (record, knownMetadata = null) => {
            const metadata = knownMetadata || await invokeDataHub('getMetadata', [record.id], record.id);
            const base = metadata?.data && typeof metadata.data === 'object' && !Array.isArray(metadata.data)
                ? metadata.data : {};
            let detail = {};
            let originalText = null;
            const group = record.type || metadata?.group || '';
            if (group === 'tinh-hoa' || group === 'ky-tai') {
                try {
                    const result = await invokeDataHub('getDetail', [record.id, { signal }], record.id);
                    if (result && typeof result === 'object' && !Array.isArray(result)) detail = result;
                } catch (error) {
                    if (signal?.aborted || error?.name === 'AbortError') throw error;
                    datahubFailures.push({ method: 'getDetail', id: record.id, critical: true, message: error?.message || 'Detail hydration failed.' });
                    console.warn('[RAG] Không tải được hồ sơ chi tiết:', record.id, error);
                }
            }
            // Original poem text is a separate, explicitly verified source.
            // Hydrate it through DataHub's existing ID + contentFile validator;
            // never infer a text URL from a title or basename.
            if (group === 'tinh-hoa') {
                try {
                    const result = await invokeDataHub('getWorkContent', [record.id, { signal }], record.id);
                    if (result && typeof result === 'object' && !Array.isArray(result)
                        && result.id === record.id && typeof result.content === 'string' && result.content.trim()) {
                        originalText = result;
                    }
                } catch (error) {
                    if (signal?.aborted || error?.name === 'AbortError') throw error;
                    datahubFailures.push({ method: 'getWorkContent', id: record.id, critical: true, message: error?.message || 'Original text hydration failed.' });
                    console.warn('[RAG] Không tải được văn bản gốc đã xác minh:', record.id, error);
                }
            }
            const data = { ...base, ...detail };
            // Prefer verified original text, then full detail, then the search excerpt.
            const content = originalText?.content || detail.content || data.content
                || record.content || data.desc || data.description || data.bio || '';
            return {
                ...record,
                title: record.title || data.title || data.name || '',
                author: record.author || data.author || '',
                type: group,
                data,
                sourcePath: record.sourcePath || data.file || data.sourcePath || data.source_path || '',
                contentPath: record.contentPath || data.contentFile || data.contentPath || data.content_path || '',
                metadataPath: record.metadataPath || data.metadataFile || data.metadataPath || data.metadata_path || '',
                contentSourcePath: originalText?.sourceFile || '',
                contentSourceType: originalText?.sourceType || '',
                content: this.cleanText(content)
            };
        };

        const records = await Promise.all(candidates.map(record => hydrateRecord(record)));
        // Expand only the explicit relationship fields supplied by DataHub's
        // structured graph. Never infer links from matching author/title text.
        const graphSeeds = plan?.graphExpansion === false && !resolved?.id
            ? []
            : records.filter(record => ['tinh-hoa', 'ky-tai'].includes(record.type))
                .slice(0, plan?.limits?.maxGraphSeeds || 5);
        const primaryIds = new Set(records.map(record => record.id));
        const relatedById = new Map();
        for (const seed of graphSeeds) {
            if (signal?.aborted) {
                throw Object.assign(new Error('RAG request was aborted.'), { name: 'AbortError' });
            }
            try {
                const graph = await invokeDataHub('getGraph', [seed.id], seed.id);
                if (!graph || typeof graph !== 'object' || Array.isArray(graph)) continue;
                const relationFields = seed.type === 'tinh-hoa'
                    ? [
                        ['author', 'written_by'],
                        ['collectiveAuthors', 'collective_authorship'],
                        ['collectionSubjects', 'collection_subject'],
                        ['sourceWork', 'source_work'],
                        ['relatedWorks', 'related_work']
                    ]
                    : [
                        ['works', 'wrote'],
                        ['collections', 'collection'],
                        ['collectiveWorks', 'collective_authorship']
                    ];
                for (const [field, relation] of relationFields) {
                    const value = graph[field];
                    const linked = Array.isArray(value) ? value : (value ? [value] : []);
                    for (const item of linked) {
                        if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !item.id.trim()
                            || primaryIds.has(item.id)) continue;
                        if (!relatedById.has(item.id)) relatedById.set(item.id, { id: item.id, relation });
                        if (relatedById.size >= (plan?.limits?.maxRelatedRecords || 6)) break;
                    }
                    if (relatedById.size >= (plan?.limits?.maxRelatedRecords || 6)) break;
                }
            } catch (error) {
                if (signal?.aborted || error?.name === 'AbortError') throw error;
                datahubFailures.push({
                    method: 'getGraph',
                    id: seed.id,
                    critical: plan?.graphExpansion === true,
                    message: error?.message || 'Graph expansion failed.'
                });
                console.warn('[RAG] Không mở rộng được đồ thị liên kết:', seed.id, error);
            }
            if (relatedById.size >= 6) break;
        }

        const relatedRecords = await Promise.all([...relatedById].map(async ([id, reference]) => {
            if (signal?.aborted) {
                throw Object.assign(new Error('RAG request was aborted.'), { name: 'AbortError' });
            }
            const metadata = await invokeDataHub('getMetadata', [id], id);
            if (!metadata?.data || typeof metadata.data !== 'object' || Array.isArray(metadata.data)) return null;
            const related = await hydrateRecord({
                ...reference,
                title: metadata.data.title || metadata.data.name || '',
                author: metadata.data.author || '',
                type: metadata.group || ''
            }, metadata);
            return related.title ? related : null;
        }));
        const allRecords = [...records, ...relatedRecords.filter(Boolean)];
        return {
            records: allRecords,
            assessment: plan ? AgenticRagPlanner.assess(plan, allRecords) : null,
            datahub: {
                status: datahubFailures.length ? 'degraded' : 'ok',
                failures: datahubFailures
            }
        };
    }

    async ask(question, { onProgress, onToken, resolveConversationContext, signal, invokeCapability, requestContext } = {}) {
        const text = typeof question === 'string' ? question.trim() : '';
        if (!text) return { answer: 'Hãy nhập câu hỏi trước khi tra cứu.', source: 'empty', meta: [] };
        if (Array.from(text).length > 5000) return { answer: 'Câu hỏi vượt giới hạn 5000 ký tự Unicode; Mộc không xử lý truy vấn bị cắt cụt.', source: 'moc-input-invalid', meta: [], error: 'MOC_INPUT_TOO_LONG' };
        const parsedInput = requestContext?.parsedInput || SmartInputParser.parse(text);
        try {
            // Resolve conversational references before choosing either runtime.
            // The resolved entity is transported as context metadata, never as proof.
            const context = typeof resolveConversationContext === 'function'
                ? await resolveConversationContext()
                : {};
            if (signal?.aborted) throw Object.assign(new Error('RAG request was aborted.'), { name: 'AbortError' });
            const inputContract = buildLocalAgentInputContract(parsedInput, context);
            const localResult = await LocalAgentClient.ask(text, {
                signal,
                inputContract
            });
            if (localResult) {
                requestContext?.trace?.push?.({
                    stage: 'python-local-agent', status: 'completed', owner: 'moc-master-orchestrator',
                    contextEntityCount: inputContract?.context_entities?.length || 0
                });
                onProgress?.({ stage: 'local-agent', message: 'Mộc đã xử lý bằng Python local runtime.' });
                onToken?.(localResult.answer);
                return localResult;
            }
            const planningContext = {
                ...context,
                requestContract: context?.requestContract || parsedInput.requestContract,
                inputIntent: context?.inputIntent || (parsedInput.intent !== 'search' ? parsedInput.intent : undefined),
                coreKeyword: context?.coreKeyword || parsedInput.coreKeyword,
                facetQuery: context?.facetQuery || parsedInput.facetQuery,
                normalizedQuery: context?.normalizedQuery || parsedInput.normalized
            };
            let plan = AgenticRagPlanner.plan(text, planningContext);
            if (plan.intent === 'lookup') {
                const lexicalPlan = AgenticRagPlanner.plan(text);
                if (lexicalPlan.intent !== 'lookup') {
                    plan = AgenticRagPlanner.plan(text, {
                        ...planningContext,
                        inputIntent: undefined,
                        requestContract: { ...planningContext.requestContract, intent: undefined }
                    });
                }
            }
            if (requestContext && typeof requestContext === 'object') requestContext.agenticPlan = plan;
            const retrievalQuery = plan.retrievalQuery;
            requestContext?.trace?.push?.({
                stage: 'agentic-rag-planning',
                status: 'completed',
                owner: 'moc',
                strategy: plan.strategy,
                intent: plan.intent,
                searchQueryCount: Math.min(plan.queryVariants.length + 1, plan.limits.maxSearchQueries),
                graphExpansion: plan.graphExpansion
            });
            onProgress?.({ stage: 'planning', message: 'Mộc đang lập kế hoạch truy xuất theo yêu cầu...' });
            onProgress?.({ stage: 'retrieval', message: 'Đang tra cứu kho tri thức Ngọc Thanh...' });
            const retrieved = await this.retrieve(retrievalQuery, {
                signal,
                invokeCapability,
                requestContext,
                queryVariants: plan.queryVariants,
                plan
            });
            if (requestContext && typeof requestContext === 'object') {
                requestContext.agenticAssessment = retrieved.assessment;
                requestContext.datahubStatus = retrieved.datahub?.status || 'unknown';
                requestContext.datahubFailures = retrieved.datahub?.failures || [];
            }
            requestContext?.trace?.push?.({
                stage: 'agentic-rag-assessment',
                status: retrieved.assessment?.decision || 'completed',
                recordCount: retrieved.assessment?.recordCount || 0,
                usefulRecordCount: retrieved.assessment?.usefulRecordCount || 0,
                targetFound: retrieved.assessment?.targetFound ?? null,
                datahubStatus: retrieved.datahub?.status || 'unknown',
                datahubFailureCount: retrieved.datahub?.failures?.length || 0
            });
            if (retrieved.datahub?.failures?.some(failure => failure.critical)) {
                const evidenceContract = buildEvidenceContract([], 'degraded');
                if (requestContext && typeof requestContext === 'object') requestContext.evidenceContract = evidenceContract;
                return {
                    answer: 'DataHub gặp lỗi khi xác minh nguồn hoặc mở rộng quan hệ. Mộc dừng tổng hợp để không trình bày dữ liệu chưa được đối chiếu như kết quả hoàn chỉnh.',
                    source: 'moc-rag-degraded',
                    meta: [],
                    datahubStatus: 'degraded',
                    datahubFailures: retrieved.datahub.failures,
                    evidenceContract
                };
            }
            if (signal?.aborted) throw Object.assign(new Error('RAG request was aborted.'), { name: 'AbortError' });
            if (!retrieved.records.length) {
                const evidenceContract = buildEvidenceContract([], retrieved.datahub?.status === 'degraded' ? 'degraded' : 'empty');
                if (requestContext && typeof requestContext === 'object') requestContext.evidenceContract = evidenceContract;
                return {
                    answer: 'Chưa tìm thấy bản ghi đủ liên quan trong dữ liệu Ngọc Thanh để trả lời câu hỏi này. Mộc không tự bổ sung thông tin ngoài kho dữ liệu.',
                    source: 'moc-rag-empty', meta: [],
                    datahubStatus: retrieved.datahub?.status || 'unknown',
                    datahubFailures: retrieved.datahub?.failures || [],
                    evidenceContract
                };
            }
            onProgress?.({ stage: 'reasoning', message: 'Mộc đang đối chiếu dữ kiện và trạng thái kiểm chứng...' });
            const result = this.moc.answer(text, retrieved.records, {
                ...context,
                agenticPlan: plan,
                agenticAssessment: retrieved.assessment
            });
            if (!result?.answer) {
                return { answer: 'Các bản ghi tìm được chưa cung cấp đủ căn cứ để trả lời câu hỏi này.', source: 'moc-rag-empty', meta: [] };
            }
            onProgress?.({ stage: 'validation', message: 'Đang kiểm tra ID nguồn...' });
            const selectedEvidence = Array.isArray(result.meta) ? result.meta : retrieved.records;
            const evidenceContract = buildEvidenceContract(selectedEvidence, retrieved.datahub?.status === 'degraded' ? 'degraded' : (selectedEvidence.length ? 'available' : 'empty'));
            if (requestContext && typeof requestContext === 'object') requestContext.evidenceContract = evidenceContract;
            onToken?.(result.answer);
            return {
                ...result,
                datahubStatus: retrieved.datahub?.status || 'unknown',
                datahubFailures: retrieved.datahub?.failures || [],
                evidenceContract
            };
        } catch (error) {
            if (signal?.aborted || error?.name === 'AbortError') {
                return { answer: '', source: 'moc-rag-cancelled', meta: [] };
            }
            console.error('[RAG] Lỗi xử lý bằng Native Mộc:', error);
            return {
                answer: 'Đã tra cứu dữ liệu nhưng Mộc chưa thể hoàn tất việc đối chiếu. Hãy thử lại sau.',
                detail: error?.message || 'Lỗi runtime nội bộ',
                source: 'moc-rag-error', meta: []
            };
        }
    }
}
