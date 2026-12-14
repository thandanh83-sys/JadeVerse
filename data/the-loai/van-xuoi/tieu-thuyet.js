// Hồ sơ dữ liệu thể loại; được nạp trực tiếp bởi js/main.js.
const record = {
  "id": "tieu-thuyet",
  "name": "Tiểu thuyết",
  "name_en": "Novel",
  "parent": "van-xuoi",
  "classification": "the-loai",
  "description": "Tác phẩm tự sự cỡ lớn, phản ánh bức tranh xã hội rộng lớn với nhiều tuyến nhân vật và sự kiện đan xen. Có khả năng bao quát hiện thực và đi sâu vào thế giới nội tâm.",
  "related": [
    "so-do",
    "tat-den",
    "toi-ac-va-hinh-phat",
    "chien-tranh-va-hoa-binh"
  ],
  "verificationStatus": "needs-source",
  "verificationNote": "Định nghĩa hiện là phần giải thích khái quát của bộ dữ liệu; chưa có nguồn học thuật được gắn trực tiếp để kiểm chứng từng mệnh đề.",
  "relatedAuthors": [],
  "relatedTheory": []
};
export default Object.freeze(record);
