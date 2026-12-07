/**
 * Compatibility facade for the former MasterAI entry point.
 *
 * Mộc is the only production orchestrator. MasterAI and AIDispatcher remain
 * aliases of the exact same object so existing imports keep working.
 */
export {
    MocAI,
    MocAI as MasterAI,
    MocAI as AIDispatcher,
    MOC_VERSION,
    MASTER_VERSION
} from './moc-master.js';
