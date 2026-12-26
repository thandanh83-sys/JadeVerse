import { MathSimulatorCapability } from '../math-simulator.js';
export const taskId='evaluate-expression';
export function run(input,options={}){return MathSimulatorCapability.evaluateExpression(input,options);}
