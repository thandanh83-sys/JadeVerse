/** One task entrypoint: analyze-work. Keep this module scoped to this task. */
import { AnalysisCapability } from '../analysis.js';
export const taskId = 'analyze-work';
export function run(input, options = {}) {
    return AnalysisCapability.analyze(input, options);
}
