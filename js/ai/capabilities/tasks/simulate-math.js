import { MathSimulatorCapability } from '../math-simulator.js';
export const taskId = 'simulate-math';
export function run(input) { return MathSimulatorCapability.simulate(input); }
