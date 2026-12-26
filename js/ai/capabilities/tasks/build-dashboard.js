import { VisualizationCapability } from '../visualization.js';
export const taskId = 'build-dashboard';
export function run(input, context = {}) { return VisualizationCapability.buildDashboard(input, context); }
