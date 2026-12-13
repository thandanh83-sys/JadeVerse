/** One task entrypoint: get-character-info. Keep this module scoped to this task. */
import { CharacterCapability } from '../character.js';
export const taskId = 'get-character-info';
export function run(input, context = {}) {
    return CharacterCapability.getCharacterInfo(input, context);
}
