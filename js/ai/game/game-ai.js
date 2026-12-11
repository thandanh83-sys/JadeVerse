import { DataHub } from "../../network/data-hub.js";
import { GameKnowledgeAgent } from "./agents/game-knowledge-agent.js";
import { GameDistractorAgent } from "./agents/game-distractor-agent.js";
import { GameQuestionAgent } from "./agents/game-question-agent.js";
import { GameValidationAgent } from "./agents/game-validation-agent.js";
import { GameHostAgent } from "./agents/game-host-agent.js";
import { GAME_MODES, getGameMode } from "./game-modes.js";

/**
 * Mộc Game AI facade.
 * The initial implementation creates fresh, evidence-linked questions from
 * verified catalogue records. It does not claim to be a standalone LLM.
 */
export class GameAI {
  constructor({ dataHub = DataHub, worksProvider = null, questionWriter = null, random = Math.random } = {}) {
    this.dataHub = dataHub;
    this.knowledgeAgent = new GameKnowledgeAgent({ dataHub, worksProvider });
    this.distractorAgent = new GameDistractorAgent({ random });
    this.questionAgent = new GameQuestionAgent({
      knowledgeAgent: this.knowledgeAgent,
      distractorAgent: this.distractorAgent,
      questionWriter,
      random
    });
    this.validationAgent = new GameValidationAgent({ dataHub });
    this.hostAgent = new GameHostAgent({
      questionAgent: this.questionAgent,
      validationAgent: this.validationAgent,
      dataHub,
      random
    });
  }

  getModes() {
    return GAME_MODES.map(mode => ({ ...mode }));
  }

  getMode(keyOrId) {
    const mode = getGameMode(keyOrId);
    return mode ? { ...mode } : null;
  }

  async createQuestion(options = {}) {
    return this.hostAgent.createQuestion(options);
  }

  async createRound({ count = 10, ...options } = {}) {
    const total = Math.max(1, Math.min(50, Math.floor(Number(count) || 10)));
    const questions = [];
    const answerKeys = [];
    for (let index = 0; index < total; index += 1) {
      const result = await this.createQuestion(options);
      if (!result.ok) break;
      questions.push(result.question);
      answerKeys.push(result.answerKey);
    }
    return {
      ok: questions.length > 0,
      requested: total,
      generated: questions.length,
      questions,
      answerKeys,
      complete: questions.length === total
    };
  }

  clearSessionHistory(sessionId) {
    this.hostAgent.clearSessionHistory(sessionId);
  }
}

export const MocGameAI = new GameAI();
