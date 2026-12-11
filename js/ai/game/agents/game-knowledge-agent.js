import { DataHub } from "../../../network/data-hub.js";
import { isVerifiedSingleAuthorAttribution } from "../../work-policy.js";

const text = value => typeof value === "string" ? value.trim() : "";
const recordId = value => {
  const id = value?.id;
  return typeof id === "string" || (typeof id === "number" && Number.isFinite(id))
    ? String(id).trim()
    : "";
};
const isVerifiedBibliography = record =>
  record && typeof record === "object" && record.verificationStatus === "verified";

export class GameKnowledgeAgent {
  constructor({ dataHub = DataHub, worksProvider = null } = {}) {
    this.dataHub = dataHub;
    this.worksProvider = worksProvider;
  }

  getVerifiedWorks() {
    const records = this.worksProvider
      ? this.worksProvider()
      : this.dataHub.getAllWorks?.();
    if (!Array.isArray(records)) return [];
    return records.filter(record =>
      isVerifiedBibliography(record) && recordId(record) && text(record.title)
    );
  }

  getVerifiedAuthorWorkPairs() {
    return this.getVerifiedWorks()
      .filter(work => isVerifiedSingleAuthorAttribution(work))
      .map(work => {
        const authorName = text(work.author)
          || (Array.isArray(work.authors) ? text(work.authors[0]) : "");
        const authorId = text(work.authorId);
        const resolved = authorId
          ? { id: authorId, group: "ky-tai" }
          : (authorName ? this.dataHub.resolveIdFromQuery?.(authorName) : null);
        if (!authorName || !resolved || resolved.group !== "ky-tai") return null;
        const authorMeta = this.dataHub.getMetadata?.(resolved.id);
        if (!authorMeta || authorMeta.group !== "ky-tai") return null;
        return {
          workId: recordId(work),
          workTitle: text(work.title),
          authorId: resolved.id,
          authorName,
          work
        };
      })
      .filter(Boolean);
  }

  getVerifiedGenres() {
    const genres = new Map();
    for (const work of this.getVerifiedWorks()) {
      const values = Array.isArray(work.the_loai)
        ? work.the_loai
        : (text(work.the_loai) ? [work.the_loai] : []);
      for (const value of values) {
        const genre = text(value);
        if (!genre) continue;
        const key = genre.toLocaleLowerCase("vi");
        if (!genres.has(key)) genres.set(key, { name: genre, workId: recordId(work) });
      }
    }
    return [...genres.values()];
  }

  getEvidenceForWork(workId) {
    const metadata = this.dataHub.getMetadata?.(String(workId));
    if (!metadata || metadata.group !== "tinh-hoa") return null;
    const record = metadata.data;
    if (!isVerifiedBibliography(record)) return null;
    return { id: String(workId), group: metadata.group, record };
  }
}
