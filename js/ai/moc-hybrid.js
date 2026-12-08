/**
 * @fileoverview Defensive compatibility adapter for retired Hybrid imports.
 *
 * The former Hybrid router, templates and answer cache are retired.
 * Legacy callers are forwarded to the single Mộc orchestrator.
 *
 * @module LegacyAdapter
 * @requires ./moc-master.js
 */

import { MocAI } from './moc-master.js';

const ADAPTER_VERSION = '2.0.0';
let hasWarnedLegacy = false;

/**
 * @typedef {Object} LegacyHybridOptions
 * @property {boolean} [bypassCache]
 * @property {string} [traceId]
 * @property {AbortSignal} [signal]
 * @property {(state: Object) => void} [onProgress]
 * @property {Object} [metadata]
 * @property {Object} [requestContext]
 */

/**
 * @typedef {Object} MocDispatchResult
 * @property {string} answer
 * @property {string} [detail]
 * @property {string} [source]
 * @property {Array<unknown>} [meta]
 * @property {boolean} [isError]
 */

/**
 * Warn once per module instance. Logging must never interrupt a legacy call.
 * @private
 * @returns {void}
 */
function warnDeprecation() {
    if (hasWarnedLegacy) return;
    hasWarnedLegacy = true;

    try {
        if (typeof console !== 'undefined' && typeof console.warn === 'function') {
            console.warn(
                "[Legacy Adapter] 'askHybrid' is deprecated; use MocAI.dispatch() directly."
            );
        }
    } catch {
        // Diagnostics are deliberately non-blocking.
    }
}

/**
 * @private
 * @param {unknown} error
 * @returns {string}
 */
function getErrorMessage(error) {
    return typeof error?.message === 'string' && error.message.trim()
        ? error.message
        : 'unknown-internal-error';
}

/**
 * Forward a legacy Hybrid request to Mộc without creating a second router.
 *
 * @param {string} question
 * @param {LegacyHybridOptions} [options={}]
 * @returns {Promise<MocDispatchResult>}
 */
export async function askHybrid(question, options = {}) {
    warnDeprecation();

    if (typeof question !== 'string') {
        return {
            answer: 'Nội dung câu hỏi không hợp lệ.',
            source: 'legacy-adapter-invalid-input',
            meta: [],
            isError: true
        };
    }

    const sanitizedQuestion = question.trim();
    if (!sanitizedQuestion) {
        return {
            answer: 'Câu hỏi đang trống.',
            source: 'legacy-adapter-empty-input',
            meta: [],
            isError: true
        };
    }

    try {
        if (!MocAI || typeof MocAI.dispatch !== 'function') {
            throw new Error('MocAI.dispatch is unavailable.');
        }

        const safeOptions = options && typeof options === 'object' && !Array.isArray(options)
            ? options
            : {};
        const existingMetadata = safeOptions.metadata
            && typeof safeOptions.metadata === 'object'
            && !Array.isArray(safeOptions.metadata)
            ? safeOptions.metadata
            : {};

        const enrichedOptions = {
            ...safeOptions,
            metadata: {
                ...existingMetadata,
                legacyAdapter: true,
                adapterVersion: ADAPTER_VERSION
            }
        };

        const result = await MocAI.dispatch(sanitizedQuestion, enrichedOptions);
        if (!result || typeof result !== 'object' || Array.isArray(result)) {
            throw new Error('MocAI.dispatch returned an invalid result.');
        }

        // Preserve the answer/source/meta contract and identify the sole orchestrator.
        return {
            ...result,
            orchestration: result.orchestration || 'moc-unified'
        };
    } catch (error) {
        try {
            if (typeof console !== 'undefined' && typeof console.error === 'function') {
                console.error('[Legacy Adapter] MocAI dispatch failed:', error);
            }
        } catch {
            // Diagnostics are deliberately non-blocking.
        }

        return {
            answer: 'Mộc chưa thể xử lý yêu cầu do một lỗi nội bộ. Vui lòng thử lại sau.',
            detail: 'legacy-adapter-dispatch-failed',
            source: 'legacy-adapter-fallback',
            meta: [],
            isError: true
        };
    }
}

/**
 * Invalidate Mộc's shared data cache for compatibility with legacy callers.
 *
 * This intentionally does not clear conversation memory. That operation has
 * a separate explicit API: MocAI.clearConversationMemory().
 *
 * @returns {Promise<boolean>} True when the Mộc cache invalidation API ran.
 */
export async function clearHybridCache() {
    warnDeprecation();

    try {
        if (!MocAI || typeof MocAI.clearDataCache !== 'function') return false;
        await MocAI.clearDataCache();
        return true;
    } catch (error) {
        try {
            if (typeof console !== 'undefined' && typeof console.error === 'function') {
                console.error('[Legacy Adapter] Mộc data-cache invalidation failed:', error);
            }
        } catch {
            // Diagnostics are deliberately non-blocking.
        }
        return false;
    }
}
