// Hồ sơ dữ liệu thể loại; được nạp trực tiếp bởi js/main.js.
const record = {
  "id": "truyen-ngan",
  "name": "Truyện ngắn",
  "name_en": "Short Story",
  "parent": "van-xuoi",
  "classification": "the-loai",
  "description": "Tác phẩm tự sự cỡ nhỏ, thường tập trung vào một sự kiện hoặc một vài nhân vật trong khoảng thời gian ngắn. Cốt truyện thường có nút thắt và mở ra những chiêm nghiệm sâu sắc.",
  "related": [
    "lao-hac",
    "chi-pheo",
    "vo-nhat",
    "chiec-luoc-nga",
    "ben-que"
  ],
  "relatedTheory": [
    "quyen-iv"
  ],
  "verificationStatus": "needs-source",
  "verificationNote": "Định nghĩa hiện là phần giải thích khái quát của bộ dữ liệu; chưa có nguồn học thuật được gắn trực tiếp để kiểm chứng từng mệnh đề.",
  "relatedAuthors": []
};
export default Object.freeze(record);
