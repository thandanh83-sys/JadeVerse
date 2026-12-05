import test from "node:test";
import assert from "node:assert/strict";
import { SmartInputParser } from "../js/ai/smart-input-parser.js";
import { VDSearchEngine } from "../js/search.js";
import { APP_DATA, STATE } from "../js/config.js";
import { AgentMap } from "../js/ai/agents/index.js";
import { MasterAI } from "../js/ai/master.js";
import { MemoryEngine } from "../js/ai/memory-engine.js";

const fixtureRecords = [
  {
    id: "work-truyen-kieu",
    group: "tinh-hoa",
    key: "tinh-hoa:work-truyen-kieu",
    data: {
      id: "work-truyen-kieu",
      title: "Truyện Kiều",
      author: "Nguyễn Du",
      desc: "Truyện thơ Nôm về thân phận con người và khát vọng công lý.",
      tags: ["truyện thơ", "lục bát", "thân phận", "công lý"],
      cam_xuc: ["bi thương", "nhân đạo"],
      the_loai: ["Truyện thơ Nôm", "Lục bát"],
      era: "đầu thế kỷ XIX",
      script: "Chữ Nôm"
    }
  },
  {
    id: "work-chi-pheo",
    group: "tinh-hoa",
    key: "tinh-hoa:work-chi-pheo",
    data: {
      id: "work-chi-pheo",
      title: "Chí Phèo",
      author: "Nam Cao",
      desc: "Bi kịch bị cự tuyệt quyền làm người trong xã hội cũ.",
      tags: ["truyện ngắn", "hiện thực", "tha hóa", "quyền làm người"],
      cam_xuc: ["xót xa", "bi kịch"]
    }
  },
  {
    id: "author-nguyen-du",
    group: "ky-tai",
    key: "ky-tai:author-nguyen-du",
    data: {
      id: "author-nguyen-du",
      title: "Chân Dung Tác Giả: Nguyễn Du",
      nationality: "Việt Nam",
      era: "thế kỷ XVIII–XIX",
      style: ["thơ trữ tình", "tự sự", "ngôn ngữ tinh luyện"]
    }
  }
];

function installSearchFixture() {
  const previous = {
    records: STATE.GLOBAL_RECORDS,
    index: STATE.GLOBAL_INDEX,
    byKey: STATE.GLOBAL_INDEX_BY_KEY,
    works: APP_DATA.WORKS_DATA,
    authors: APP_DATA.AUTHOR_DATA
  };
  STATE.GLOBAL_RECORDS = fixtureRecords;
  STATE.GLOBAL_INDEX = new Map(fixtureRecords.map(record => [record.id, record]));
  STATE.GLOBAL_INDEX_BY_KEY = new Map(fixtureRecords.map(record => [record.key, record]));
  APP_DATA.WORKS_DATA = fixtureRecords.filter(record => record.group === "tinh-hoa").map(record => record.data);
  APP_DATA.AUTHOR_DATA = fixtureRecords.filter(record => record.group === "ky-tai").map(record => record.data);
  return () => {
    STATE.GLOBAL_RECORDS = previous.records;
    STATE.GLOBAL_INDEX = previous.index;
    STATE.GLOBAL_INDEX_BY_KEY = previous.byKey;
    APP_DATA.WORKS_DATA = previous.works;
    APP_DATA.AUTHOR_DATA = previous.authors;
  };
}

test("SEARCH STRESS — exact, alias, diacritic, case and punctuation variants", async t => {
  const restore = installSearchFixture();
  const cases = [
    ["Truyện Kiều", "work-truyen-kieu"],
    ["truyện kiều", "work-truyen-kieu"],
    ["TRUYỆN KIỀU", "work-truyen-kieu"],
    ["Truyen Kieu", "work-truyen-kieu"],
    ["truyen kieu", "work-truyen-kieu"],
    ["  Truyện Kiều  ", "work-truyen-kieu"],
    ["“Truyện Kiều”", "work-truyen-kieu"],
    ["Chí Phèo", "work-chi-pheo"],
    ["chi pheo", "work-chi-pheo"],
    ["CHÍ PHÈO!", "work-chi-pheo"],
    ["Nguyễn Du", "author-nguyen-du"],
    ["nguyen du", "author-nguyen-du"],
    ["NGUYỄN DU", "author-nguyen-du"],
    ["Chân Dung Tác Giả: Nguyễn Du", "author-nguyen-du"]
  ];
  try {
    for (const [query, expectedId] of cases) {
      await t.test(query, () => {
        const results = VDSearchEngine.search(query);
        assert.ok(results.length > 0, "expected at least one result");
        assert.equal(results[0].id, expectedId, JSON.stringify(results));
      });
    }
  } finally {
    restore();
  }
});

test("SEARCH STRESS — multi-token, author, tag and mood retrieval", async t => {
  const restore = installSearchFixture();
  const cases = [
    ["truyện thơ", "work-truyen-kieu"],
    ["lục bát", "work-truyen-kieu"],
    ["thân phận", "work-truyen-kieu"],
    ["công lý", "work-truyen-kieu"],
    ["bi thương", "work-truyen-kieu"],
    ["nhân đạo", "work-truyen-kieu"],
    ["truyện ngắn", "work-chi-pheo"],
    ["hiện thực", "work-chi-pheo"],
    ["tha hóa", "work-chi-pheo"],
    ["quyền làm người", "work-chi-pheo"],
    ["xót xa", "work-chi-pheo"],
    ["bi kịch", "work-chi-pheo"],
    ["chữ nôm", "work-truyen-kieu"],
    ["đầu thế kỷ xix", "work-truyen-kieu"],
    ["truyện thơ nôm", "work-truyen-kieu"],
    ["thơ trữ tình", "author-nguyen-du"],
    ["ngôn ngữ tinh luyện", "author-nguyen-du"],
    ["thế kỷ xviii", "author-nguyen-du"],
    ["việt nam", "author-nguyen-du"]
  ];
  try {
    for (const [query, expectedId] of cases) {
      await t.test(query, () => {
        const results = VDSearchEngine.search(query);
        assert.ok(results.some(result => result.id === expectedId), JSON.stringify(results));
      });
    }
  } finally {
    restore();
  }
});

test("SEARCH STRESS — empty and unrelated queries do not fabricate results", () => {
  const restore = installSearchFixture();
  try {
    for (const query of ["", "   ", "\n\t"]) {
      assert.deepEqual(VDSearchEngine.search(query), []);
    }
    assert.deepEqual(VDSearchEngine.search("zzzxylophone qqqvortex"), []);
  } finally {
    restore();
  }
});

const difficultyMatrix = [
  {
    level: "Cơ bản",
    expected: "factoid",
    questions: [
      "Ai viết Truyện Kiều?",
      "Tác giả của Chí Phèo là ai?",
      "Tóm tắt Truyện Kiều",
      "Nội dung chính Chí Phèo",
      "Truyện Kiều của ai?"
    ]
  },
  {
    level: "Trung bình",
    expected: "list-author-works",
    questions: [
      "Nguyễn Du có những tác phẩm gì?",
      "Nguyễn Du có những tác phẩm nào?",
      "Các tác phẩm của Nguyễn Du",
      "Những tác phẩm của Nguyễn Du là gì?",
      "Liệt kê tác phẩm của Nguyễn Du",
      "Tác phẩm nào của Nguyễn Du?",
      "Nguyễn Du sáng tác những tác phẩm nào?",
      "Nguyễn Du viết những tác phẩm gì?",
      "Cho tôi biết tác phẩm của Nguyễn Du",
      "Hãy kể tên các tác phẩm của Nguyễn Du."
    ]
  },
  {
    level: "Khó",
    expected: "analyze",
    questions: [
      "Phân tích nghệ thuật xây dựng nhân vật Thúy Kiều trong Truyện Kiều.",
      "Hãy phân tích mối quan hệ giữa thân phận cá nhân và trật tự xã hội trong Truyện Kiều.",
      "Cảm nhận chiều sâu nhân đạo thể hiện qua bi kịch của nhân vật Chí Phèo.",
      "Bình giảng giá trị biểu đạt của ngôn ngữ và hình ảnh trong Truyện Kiều.",
      "Đánh giá nghệ thuật tự sự và cách khắc họa tâm lý nhân vật trong Chí Phèo.",
      "Phân tích ý nghĩa của bi kịch bị cự tuyệt quyền làm người trong tác phẩm Chí Phèo.",
      "Từ góc nhìn thi pháp, hãy phân tích vai trò của kết cấu và điểm nhìn trần thuật trong tác phẩm.",
      "Phân tích và làm rõ giá trị hiện thực và nhân đạo được thể hiện qua số phận nhân vật trung tâm.",
      "Phân tích sự vận động tâm lý nhân vật qua các bước ngoặt quan trọng của câu chuyện.",
      "Bình luận cách tác giả sử dụng đối thoại, độc thoại và chi tiết nghệ thuật để thể hiện chủ đề."
    ]
  },
  {
    level: "Rất khó",
    expected: "analyze",
    questions: [
      "Phân tích đồng thời kết cấu, điểm nhìn trần thuật, ngôn ngữ và hệ thống hình tượng; chỉ ra quan hệ giữa hình thức nghệ thuật với tư tưởng của Truyện Kiều.",
      "Đặt bi kịch cá nhân trong quan hệ với cấu trúc xã hội, chuẩn mực đạo đức và quyền tự quyết; phân tích cách Chí Phèo tổ chức các xung đột ấy.",
      "Phân tích các chi tiết có thể kiểm chứng trong văn bản, phân biệt điều tác phẩm trực tiếp khẳng định với cách diễn giải của người đọc.",
      "Phân tích nghịch lý giữa khát vọng sống lương thiện và cơ chế xã hội đẩy nhân vật vào tha hóa; đánh giá vai trò của diễn biến tâm lý.",
      "Phân tích sự tương tác giữa ngôn ngữ nhân vật, giọng kể và khoảng cách trần thuật trong việc tạo nên sắc thái mỉa mai và xót thương.",
      "Phân tích hình tượng nhân vật trong quan hệ với chủ đề tác phẩm, đồng thời chỉ ra giới hạn của một cách đọc chỉ dựa trên hoàn cảnh lịch sử.",
      "Phân tích cách hình thức thể loại chi phối nhịp kể, tổ chức thời gian và khả năng biểu đạt xung đột nội tâm.",
      "Tách luận điểm, dẫn chứng và suy luận khi đánh giá giá trị nhân đạo; không dùng nhận định khái quát thay cho chứng cứ văn bản.",
      "Đánh giá nhiều cách diễn giải có thể có về một chi tiết nghệ thuật, chỉ ra cách nào được văn bản hỗ trợ tốt hơn và vì sao.",
      "Phân tích quan hệ giữa số phận cá nhân, quyền lực xã hội và cấu trúc tự sự; nêu rõ đâu là dữ kiện, đâu là giả thuyết diễn giải."
    ]
  },
  {
    level: "Khó — so sánh",
    expected: "compare",
    questions: [
      "So sánh Truyện Kiều và Chí Phèo.",
      "Đối chiếu cách xây dựng nhân vật trong Truyện Kiều và Chí Phèo.",
      "So sánh giá trị nhân đạo của hai tác phẩm trong bối cảnh lịch sử riêng.",
      "So sánh điểm giống và khác trong cách tổ chức xung đột giữa hai tác phẩm.",
      "So sánh hai hình tượng nhân vật để làm rõ quan niệm về con người và xã hội.",
      "So sánh vai trò của ngôn ngữ nghệ thuật và điểm nhìn trần thuật trong hai văn bản.",
      "So sánh kết cấu, giọng điệu và cách kết thúc để giải thích khác biệt về hiệu quả tư tưởng.",
      "So sánh cách hai tác giả biểu đạt bi kịch cá nhân mà không đồng nhất bối cảnh sáng tác.",
      "So sánh những tương đồng về chủ đề nhưng khác biệt về hình thức thể loại và phương thức biểu đạt.",
      "So sánh điểm gặp gỡ và giới hạn khi đặt hai tác phẩm thuộc hai thời kỳ văn học khác nhau cạnh nhau."
    ]
  },
  {
    level: "Rất khó — truy vấn mở cần thận trọng",
    expected: "search",
    questions: [
      "Hãy cung cấp một nhận định chưa được nêu rõ trong câu hỏi khi không có dẫn chứng từ văn bản gốc.",
      "Trong toàn bộ lịch sử văn học Việt Nam, hãy xác định tác phẩm tiêu biểu nhất.",
      "Hãy xác định chính xác mọi ảnh hưởng liên văn bản của tác phẩm mà không có danh mục nguồn.",
      "Cho biết một chi tiết chưa có trong dữ liệu nội bộ và khẳng định nguyên văn của nó.",
      "Một tác phẩm không nêu tên, không cung cấp văn bản và không xác định tác giả.",
      "Hãy xác định ý định riêng tư của tác giả chỉ từ một biểu hiện đơn lẻ.",
      "Tra cứu mọi dị bản của văn bản trên toàn bộ thư viện khi chưa có nguồn kiểm chứng.",
      "Nêu số liệu thống kê toàn diện về tiếp nhận tác phẩm mà không chỉ định thời kỳ hoặc nguồn."
    ]
  }
];

test("QUESTION ROUTING STRESS — multi-level natural-language matrix", async t => {
  for (const group of difficultyMatrix) {
    await t.test(group.level, async st => {
      for (const question of group.questions) {
        await st.test(question, () => {
          assert.equal(SmartInputParser.parse(question).intent, group.expected);
        });
      }
    });
  }
});

test("QUESTION ROUTING STRESS — author nationality and style facets", () => {
  const cases = [
    ["Tác giả Việt Nam", "find-authors-by-nationality", "viet nam"],
    ["Các nhà văn Pháp", "find-authors-by-nationality", "phap"],
    ["Tác giả theo phong cách trào phúng", "find-authors-by-style", "trao phung"],
    ["Nhà văn phong cách hiện thực", "find-authors-by-style", "hien thuc"]
  ];
  for (const [question, intent, facet] of cases) {
    const parsed = SmartInputParser.parse(question);
    assert.equal(parsed.intent, intent, question);
    assert.equal(parsed.isFactoid, true, question);
    assert.equal(parsed.facetQuery, facet, question);
  }
});

test("QUESTION ROUTING STRESS — long and adversarial input stays bounded", () => {
  const longQuestion = "Phân tích ".repeat(900) + "Truyện Kiều";
  const parsed = SmartInputParser.parse(longQuestion);
  assert.equal(parsed.raw.length, 5000);
  assert.equal(parsed.intent, "analyze");
  assert.doesNotThrow(() => SmartInputParser.parse("<script>alert(1)</script>"));
  assert.doesNotThrow(() => SmartInputParser.parse(null));
  assert.doesNotThrow(() => SmartInputParser.parse({ question: "Truyện Kiều" }));
});

test("ANSWERING STRESS — factoid and author-work questions reach the correct specialist", async t => {
  const originalFindAuthor = AgentMap.literature.findAuthor;
  const originalSummarize = AgentMap.literature.summarize;
  const originalList = AgentMap.knowledge.listAuthorWorks;
  const originalNationality = AgentMap.knowledge.findAuthorsByNationality;
  const originalStyle = AgentMap.knowledge.findAuthorsByStyle;
  const originalSave = MemoryEngine.saveTurn;
  const calls = [];
  AgentMap.literature.findAuthor = async input => {
    calls.push(["author", input]);
    return { answer: "Tác giả đã được xác minh.", source: "test", meta: [] };
  };
  AgentMap.literature.summarize = async input => {
    calls.push(["summary", input]);
    return { answer: "Tóm tắt từ bản ghi kiểm thử.", source: "test", meta: [] };
  };
  AgentMap.knowledge.listAuthorWorks = async input => {
    calls.push(["works", input]);
    return { answer: "Danh mục tác phẩm đã truy xuất.", source: "test", meta: [] };
  };
  AgentMap.knowledge.findAuthorsByNationality = async input => {
    calls.push(["nationality", input]);
    return { answer: "Tác giả theo quốc tịch đã truy xuất.", source: "test", meta: [] };
  };
  AgentMap.knowledge.findAuthorsByStyle = async input => {
    calls.push(["style", input]);
    return { answer: "Tác giả theo phong cách đã truy xuất.", source: "test", meta: [] };
  };
  MemoryEngine.saveTurn = () => true;

  const scenarios = [
    ["Ai viết Truyện Kiều?", "author"],
    ["Tác giả của Truyện Kiều là ai?", "author"],
    ["Chí Phèo của ai?", "author"],
    ["Tóm tắt Truyện Kiều", "summary"],
    ["Nội dung chính Chí Phèo", "summary"],
    ["Nguyễn Du có những tác phẩm gì?", "works"],
    ["Liệt kê tác phẩm của Nguyễn Du", "works"],
    ["Tác giả Việt Nam", "nationality"],
    ["Tác giả theo phong cách trữ tình", "style"]
  ];
  try {
    for (const [question, expectedRoute] of scenarios) {
      await t.test(question, async () => {
        const before = calls.length;
        const result = await MasterAI.dispatch(question);
        assert.equal(calls.length, before + 1);
        assert.equal(calls.at(-1)[0], expectedRoute);
        assert.equal(typeof result.answer, "string");
        assert.notEqual(result.source, "error");
      });
    }
  } finally {
    AgentMap.literature.findAuthor = originalFindAuthor;
    AgentMap.literature.summarize = originalSummarize;
    AgentMap.knowledge.listAuthorWorks = originalList;
    AgentMap.knowledge.findAuthorsByNationality = originalNationality;
    AgentMap.knowledge.findAuthorsByStyle = originalStyle;
    MemoryEngine.saveTurn = originalSave;
  }
});

test("ANSWERING STRESS — unknown difficult questions abstain instead of inventing records", async () => {
  const restore = installSearchFixture();
  const originalSave = MemoryEngine.saveTurn;
  MemoryEngine.saveTurn = () => true;
  try {
    const result = await MasterAI.dispatch("Hãy xác minh một tác phẩm hoàn toàn không có trong thư mục dữ liệu");
    assert.equal(result.source, "agent-guided-search");
    assert.match(result.answer, /Chưa tìm thấy dữ liệu đủ phù hợp/);
    assert.deepEqual(result.meta, []);
  } finally {
    MemoryEngine.saveTurn = originalSave;
    restore();
  }
});
