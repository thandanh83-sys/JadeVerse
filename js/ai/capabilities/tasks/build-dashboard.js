import { VisualizationCapability } from '../visualization.js';
export const taskId='build-dashboard';
export function run(input,options={}){return VisualizationCapability.buildDashboard(input,options);}
