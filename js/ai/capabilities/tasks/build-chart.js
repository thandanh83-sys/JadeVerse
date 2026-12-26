import { VisualizationCapability } from '../visualization.js';
export const taskId = 'build-chart';
export function run(input, context = {}) { return VisualizationCapability.buildChart(input, context); }
