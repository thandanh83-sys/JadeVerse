const OPTION_KEYS = ["A", "B", "C", "D"];
const clean = value => typeof value === "string" ? value.trim() : "";

export class GameValidationAgent {
  constructor({ dataHub } = {}) {
    this.dataHub = dataHub;
  }

  validate(question, { difficulty = "easy" } = {}) {
    const issues = [];
    if (!question || typeof question !== "object") {
      return { ok: false, status: "rejected", issues: ["QUESTION_NOT_OBJECT"] };
    }
    if (!clean(question.question)) issues.push("QUESTION_TEXT_MISSING");
    if (!question.options || typeof question.options !== "object") issues.push("OPTIONS_MISSING");

    const options = OPTION_KEYS.map(key => clean(question.options?.[key]));
    if (options.some(value => !value)) issues.push("FOUR_OPTIONS_REQUIRED");
    const normalized = options.map(value => value.toLocaleLowerCase("vi"));
    if (new Set(normalized).size !== 4) issues.push("OPTIONS_NOT_UNIQUE");

    const correct = clean(question.correctValue);
    if (!correct || options.filter(value => value === correct).length !== 1) {
      issues.push("EXACTLY_ONE_CORRECT_OPTION_REQUIRED");
    }

    const workId = clean(question.sources?.workId);
    const authorId = clean(question.sources?.authorId);
    if (!workId) issues.push("WORK_SOURCE_ID_REQUIRED");
    if (!Array.isArray(question.evidence) || question.evidence.length === 0) issues.push("EVIDENCE_REQUIRED");

    const metadata = workId ? this.dataHub?.getMetadata?.(workId) : null;
    if (!metadata || metadata.group !== "tinh-hoa") {
      issues.push("WORK_SOURCE_NOT_RESOLVED");
    } else if (metadata.data?.verificationStatus !== "verified") {
      if (!(difficulty === "easy" && metadata.data?.verificationStatus === "disputed")) {
        issues.push("WORK_SOURCE_NOT_VERIFIED");
      }
    }

    if (authorId) {
      const authorMeta = this.dataHub?.getMetadata?.(authorId);
      if (!authorMeta || authorMeta.group !== "ky-tai") {
        issues.push("AUTHOR_SOURCE_NOT_RESOLVED");
      } else if (metadata?.data) {
        const linkedId = clean(metadata.data.authorId)
          || this.dataHub?.resolveIdFromQuery?.(clean(metadata.data.author))?.id
          || "";
        if (linkedId !== authorId) issues.push("AUTHOR_WORK_RELATION_MISMATCH");
      }
    }

    for (const item of Array.isArray(question.evidence) ? question.evidence : []) {
      if (!item || typeof item !== "object" || !clean(item.id) || !clean(item.field)) {
        issues.push("EVIDENCE_REFERENCE_INVALID");
        continue;
      }
      if (![workId, authorId].filter(Boolean).includes(clean(item.id))) {
        issues.push("EVIDENCE_SOURCE_NOT_DECLARED");
        continue;
      }
      const source = this.dataHub?.getMetadata?.(clean(item.id));
      const value = source?.data?.[item.field];
      const evidenceValue = item.value;
      const sourceValues = Array.isArray(value) ? value.map(String) : [String(value ?? "")];
      if (!source || !sourceValues.includes(String(evidenceValue ?? ""))) {
        issues.push("EVIDENCE_VALUE_MISMATCH");
      }
    }

    return {
      ok: issues.length === 0,
      status: issues.length ? "rejected" : "verified",
      issues: [...new Set(issues)],
      correctOption: OPTION_KEYS.find(key => clean(question.options?.[key]) === correct) || null
    };
  }
}
