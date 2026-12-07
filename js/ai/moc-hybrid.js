/**
 * Compatibility adapter for legacy imports.
 *
 * The former independent template/cache/three-tier Hybrid router has been
 * retired. Requests now enter the single Mộc orchestrator.
 */
import { MocAI } from './moc-master.js';

export async function askHybrid(question, options = {}) {
    return MocAI.dispatch(question, options);
}

// Retained only for callers from older releases; Mộc has no Hybrid answer cache.
export function clearHybridCache() {
    return true;
}
