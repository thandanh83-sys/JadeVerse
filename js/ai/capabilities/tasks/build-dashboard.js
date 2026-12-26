import { VisualizationCapability } from '../visualization.js';
export const taskId = 'build-dashboard';
export function run(input) { return VisualizationCapability.createDashboard(input); }
