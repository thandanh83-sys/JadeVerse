/**
 * Mộc Game — stable identifiers for the 30 literature game modes.
 * This file describes modes only; it deliberately contains no fixed question bank.
 */
export const GAME_MODES = Object.freeze([
  { id: "01", key: "literature-quiz", name: "Đố vui văn học", group: "recognition", status: "ready" },
  { id: "02", key: "guess-work", name: "Đoán tác phẩm", group: "recognition", status: "ready" },
  { id: "03", key: "guess-author", name: "Đoán tác giả", group: "recognition", status: "ready" },
  { id: "04", key: "mixed", name: "Trộn ngẫu nhiên", group: "recognition", status: "ready" },
  { id: "05", key: "guess-character", name: "Đoán nhân vật", group: "recognition", status: "planned" },
  { id: "06", key: "guess-quote", name: "Đoán câu thơ / câu văn", group: "recognition", status: "planned" },
  { id: "07", key: "guess-genre-from-excerpt", name: "Đoán thể loại từ đoạn trích", group: "recognition", status: "planned" },
  { id: "08", key: "guess-literary-period", name: "Đoán giai đoạn / trào lưu", group: "recognition", status: "planned" },
  { id: "09", key: "guess-rhetorical-device", name: "Đoán biện pháp tu từ", group: "recognition", status: "planned" },
  { id: "10", key: "guess-allusion", name: "Đoán điển tích – điển cố", group: "recognition", status: "planned" },
  { id: "11", key: "true-false-explain", name: "Đúng / Sai có giải thích", group: "assessment", status: "planned" },
  { id: "12", key: "find-error", name: "Tìm lỗi sai", group: "assessment", status: "planned" },
  { id: "13", key: "four-options", name: "Bốn đáp án", group: "assessment", status: "planned" },
  { id: "14", key: "match-pairs", name: "Ghép cặp", group: "ordering", status: "planned" },
  { id: "15", key: "sequence-events", name: "Sắp xếp thứ tự", group: "ordering", status: "planned" },
  { id: "16", key: "fill-blank", name: "Điền vào chỗ trống", group: "ordering", status: "planned" },
  { id: "17", key: "story-guess", name: "Mộc kể — bạn đoán", group: "story", status: "planned" },
  { id: "18", key: "character-roleplay", name: "Đóng vai nhân vật", group: "story", status: "planned" },
  { id: "19", key: "author-interview", name: "Phỏng vấn tác giả", group: "story", status: "planned" },
  { id: "20", key: "literary-investigation", name: "Điều tra văn học", group: "story", status: "planned" },
  { id: "21", key: "continue-writing", name: "Viết tiếp đoạn văn", group: "creative", status: "planned" },
  { id: "22", key: "change-perspective", name: "Đổi góc nhìn", group: "creative", status: "planned" },
  { id: "23", key: "duel-moc", name: "Đấu trí với Mộc", group: "creative", status: "planned" },
  { id: "24", key: "speed-run", name: "Đua tốc độ", group: "creative", status: "planned" },
  { id: "25", key: "daily-challenge", name: "Thử thách hàng ngày", group: "special", status: "planned" },
  { id: "26", key: "topic-play", name: "Chơi theo chủ đề", group: "special", status: "planned" },
  { id: "27", key: "school-grade", name: "Chơi theo lớp / ôn thi", group: "special", status: "planned" },
  { id: "28", key: "survival", name: "Sinh tồn", group: "special", status: "planned" },
  { id: "29", key: "author-focus", name: "Theo tác giả", group: "special", status: "planned" },
  { id: "30", key: "work-focus", name: "Theo tác phẩm", group: "special", status: "planned" }
]);

export const GAME_MODE_BY_KEY = Object.freeze(
  Object.fromEntries(GAME_MODES.map(mode => [mode.key, mode]))
);

export function getGameMode(keyOrId) {
  return GAME_MODES.find(mode => mode.key === keyOrId || mode.id === String(keyOrId)) || null;
}
