import { MathSimulatorCapability } from '../math-simulator.js';
export const taskId = 'evaluate-expression';
export function run(input, context = {}) { return MathSimulatorCapability.evaluateExpression(input, context); }
