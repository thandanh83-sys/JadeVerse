import { GameValidationAgent } from "./game-validation-agent.js";

export class GameHostAgent {
  constructor({ questionAgent, validationAgent, dataHub, maxAttempts = 12, random = Math.random } = {}) {
    if (!questionAgent) throw new TypeError("GameHostAgent requires questionAgent.");
    this.questionAgent = questionAgent;
    this.validationAgent = validationAgent || new GameValidationAgent({ dataHub });
    this.maxAttempts = Math.max(1, Number(maxAttempts) || 12);
    this.random = random;
    this.usedFingerprints = new Set();
  }

  async createQuestion({ mode = "mixed", difficulty = "easy", sessionId = "anonymous" } = {}) {
    const allowedDifficulties = new Set(["easy", "medium", "hard"]);
    if (!allowedDifficulties.has(difficulty)) {
      return { ok: false, code: "INVALID_DIFFICULTY" };
    }

    for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
      const draft = await this.questionAgent.createCandidate(mode, difficulty);
      if (!draft?.ok) continue;
      const validation = this.validationAgent.validate(draft, { difficulty });
      if (!validation.ok) continue;

      const fingerprint = [
        draft.mode,
        draft.question.toLocaleLowerCase("vi"),
        draft.correctValue.toLocaleLowerCase("vi")
      ].join("|");
      const sessionFingerprint = `${sessionId}|${fingerprint}`;
      if (this.usedFingerprints.has(sessionFingerprint)) continue;
      this.usedFingerprints.add(sessionFingerprint);

      const { correctValue, ...publicQuestion } = draft;
      return {
        ok: true,
        question: {
          ...publicQuestion,
          questionId: `moc-game-${Date.now().toString(36)}-${attempt.toString(36)}`,
          options: { ...draft.options },
          correctOption: validation.correctOption,
          verification: {
            status: validation.status,
            issues: [],
            sources: { ...draft.sources }
          }
        },
        answerKey: {
          value: correctValue,
          option: validation.correctOption,
          explanation: draft.explanation
        },
        trace: {
          sessionId,
          attempt,
          agents: ["GameKnowledgeAgent", "GameQuestionAgent", "GameDistractorAgent", "GameValidationAgent"]
        }
      };
    }

    return {
      ok: false,
      code: "NO_VERIFIED_QUESTION_AVAILABLE",
      message: "Mộc chưa tạo được câu hỏi mới đủ dữ liệu và vượt qua kiểm chứng."
    };
  }

  clearSessionHistory(sessionId) {
    const prefix = `${sessionId}|`;
    for (const key of this.usedFingerprints) {
      if (key.startsWith(prefix)) this.usedFingerprints.delete(key);
    }
  }
}
