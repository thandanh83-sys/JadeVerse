import { VisualizationCapability } from '../visualization.js';
export const taskId = 'build-chart';
export function run(input) { return VisualizationCapability.createChart(input); }
