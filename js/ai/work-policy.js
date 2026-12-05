/**
 * Shared policy for surfacing works in discovery and recommendation flows.
 * Unverified bibliographic records must not be recommended as established works.
 * Disputed attributions may remain discoverable, but must be labelled explicitly.
 */
export function getRecommendationWorks(works) {
  if (!Array.isArray(works)) return [];
  return works.filter(work =>
    work && typeof work === "object" && typeof work.id === "string" &&
    work.id.trim() && work.authorshipStatus !== "unverified"
  );
}

export function formatWorkAttribution(work) {
  if (!work || typeof work !== "object") return "Khuyết danh";
  const author = String(work.author || "Khuyết danh").trim();
  if (work.authorshipStatus === "disputed") {
    const traditional = String(work.traditionalAttribution || author).trim();
    return `Theo truyền thống quy thuộc: ${traditional || "chưa rõ"} (tác quyền còn tranh luận)`;
  }
  if (work.authorshipStatus === "unverified") {
    return `Chưa xác minh: ${author}`;
  }
  return author;
}
