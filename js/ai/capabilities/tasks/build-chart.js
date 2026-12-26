import { VisualizationCapability } from '../visualization.js';
export const taskId='build-chart';
export function run(input,options={}){return VisualizationCapability.buildChart(input,options);}
