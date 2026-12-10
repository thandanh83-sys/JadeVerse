// Hồ sơ dữ liệu thể loại; được nạp trực tiếp bởi js/main.js.
const record = {
  "id": "truyen-thuyet",
  "name": "Truyền Thuyết",
  "name_en": "Legend",
  "parent": "van-hoc-dan-gian",
  "classification": "the-loai-dan-gian",
  "description": "Truyện dân gian kể về các sự kiện, nhân vật lịch sử có yếu tố thần kỳ. Thể hiện lòng tự hào dân tộc và quan niệm của nhân dân về lịch sử.",
  "related": [
    "thanh-giong",
    "son-tinh-thuy-tinh",
    "su-tich-dua-hau",
    "con-rong-chau-tien"
  ],
  "verificationStatus": "needs-source",
  "verificationNote": "Định nghĩa hiện là phần giải thích khái quát của bộ dữ liệu; chưa có nguồn học thuật được gắn trực tiếp để kiểm chứng từng mệnh đề.",
  "relatedAuthors": [],
  "relatedTheory": []
};
export default Object.freeze(record);
