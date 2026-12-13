const MODE_ROWS = [
  ["01","literature-quiz","Đố vui văn học","recognition"],
  ["02","guess-work","Đoán tác phẩm","recognition"],
  ["03","guess-author","Đoán tác giả","recognition"],
  ["04","mixed","Trộn ngẫu nhiên","recognition"],
  ["05","guess-character","Đoán nhân vật","recognition"],
  ["06","guess-quote","Đoán câu thơ / câu văn","recognition"],
  ["07","guess-genre-from-excerpt","Đoán thể loại từ đoạn trích","recognition"],
  ["08","guess-literary-period","Đoán giai đoạn / trào lưu","recognition"],
  ["09","guess-rhetorical-device","Đoán biện pháp tu từ","recognition"],
  ["10","guess-allusion","Đoán điển tích – điển cố","recognition"],
  ["11","true-false-explain","Đúng / Sai có giải thích","assessment"],
  ["12","find-error","Tìm lỗi sai","assessment"],
  ["13","four-options","Bốn đáp án","assessment"],
  ["14","match-pairs","Ghép cặp","ordering"],
  ["15","sequence-events","Sắp xếp thứ tự","ordering"],
  ["16","fill-blank","Điền vào chỗ trống","ordering"],
  ["17","story-guess","Mộc kể — bạn đoán","story"],
  ["18","character-roleplay","Đóng vai nhân vật","story"],
  ["19","author-interview","Phỏng vấn tác giả","story"],
  ["20","literary-investigation","Điều tra văn học","story"],
  ["21","continue-writing","Viết tiếp đoạn văn","creative"],
  ["22","change-perspective","Đổi góc nhìn","creative"],
  ["23","duel-moc","Đấu trí với Mộc","creative"],
  ["24","speed-run","Đua tốc độ","creative"],
  ["25","daily-challenge","Thử thách hàng ngày","special"],
  ["26","topic-play","Chơi theo chủ đề","special"],
  ["27","school-grade","Chơi theo lớp / ôn thi","special"],
  ["28","survival","Sinh tồn","special"],
  ["29","author-focus","Theo tác giả","special"],
  ["30","work-focus","Theo tác phẩm","special"]
];
export const MOC_LITERATURE_GAME_MODES = Object.freeze(MODE_ROWS.map(([id,key,name,group]) =>
  Object.freeze({ id, key, name, group, status: "implemented", availability: "data-dependent" })
));
export const LITERATURE_GAME_MODE_BY_KEY = new Map(MOC_LITERATURE_GAME_MODES.map(mode => [mode.key, mode]));
export const LITERATURE_GAME_OPTION_KEYS = ["A","B","C","D"];
