const clean = value => typeof value === "string" ? value.trim() : "";

function stableUnique(values, correctAnswer) {
  const correct = clean(correctAnswer).toLocaleLowerCase("vi");
  const seen = new Set([correct]);
  const output = [];
  for (const value of values) {
    const item = clean(value);
    const key = item.toLocaleLowerCase("vi");
    if (!item || seen.has(key)) continue;
    seen.add(key);
    output.push(item);
  }
  return output;
}

export class GameDistractorAgent {
  constructor({ random = Math.random } = {}) {
    this.random = random;
  }

  choose(correctAnswer, pool, count = 3) {
    const candidates = stableUnique(Array.isArray(pool) ? pool : [], correctAnswer);
    for (let i = candidates.length - 1; i > 0; i -= 1) {
      const j = Math.floor(this.random() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    return candidates.slice(0, Math.max(0, count));
  }

  buildOptions(correctAnswer, pool) {
    const distractors = this.choose(correctAnswer, pool, 3);
    if (distractors.length !== 3) return null;
    const options = [clean(correctAnswer), ...distractors];
    for (let i = options.length - 1; i > 0; i -= 1) {
      const j = Math.floor(this.random() * (i + 1));
      [options[i], options[j]] = [options[j], options[i]];
    }
    return Object.fromEntries(["A", "B", "C", "D"].map((key, index) => [key, options[index]]));
  }
}
