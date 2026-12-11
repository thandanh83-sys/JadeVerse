const GROUPS = [
  { key: "all", label: "Tất cả" }, { key: "recognition", label: "Nhận diện" },
  { key: "assessment", label: "Kiểm tra" }, { key: "ordering", label: "Ghép & sắp xếp" },
  { key: "story", label: "Kể chuyện" }, { key: "creative", label: "Sáng tạo" },
  { key: "special", label: "Đặc biệt" }
];
const MODE_HINTS = {
  "literature-quiz":"Trả lời câu hỏi kiến thức văn học từ hồ sơ tác phẩm.",
  "guess-work":"Nhận gợi ý về tác giả và đoán tác phẩm.",
  "guess-author":"Dựa vào tác phẩm để xác định tác giả.",
  "mixed":"Mộc chọn ngẫu nhiên một dạng câu hỏi đủ dữ liệu.",
  "guess-character":"Nhận mô tả nhân vật từ hồ sơ tác phẩm.",
  "guess-quote":"Nhận một câu trích thuộc phạm vi văn bản được phép sử dụng.",
  "guess-genre-from-excerpt":"Đoán thể loại dựa trên đoạn trích hợp lệ.",
  "guess-literary-period":"Xác định giai đoạn hoặc niên đại của tác phẩm.",
  "guess-rhetorical-device":"Nhận ví dụ và xác định biện pháp tu từ.",
  "guess-allusion":"Từ phần giải nghĩa, xác định điển tích hoặc điển cố.",
  "true-false-explain":"Chọn đúng hoặc sai rồi đọc phần đối chiếu.",
  "find-error":"Tìm và sửa một thông tin sai trong nhận định.",
  "four-options":"Trả lời câu hỏi trắc nghiệm bốn lựa chọn.",
  "match-pairs":"Ghép tác phẩm với tác giả được xác minh.",
  "sequence-events":"Sắp xếp các sự kiện theo dữ liệu nguồn.",
  "fill-blank":"Điền từ còn thiếu trong văn bản thuộc phạm vi được phép.",
  "story-guess":"Mộc tóm lược dữ kiện; bạn đoán tác phẩm.",
  "character-roleplay":"Đối thoại với nhân vật dựa trên hồ sơ.",
  "author-interview":"Phỏng vấn mô phỏng; Mộc phân biệt dữ kiện và lời thoại.",
  "literary-investigation":"Kết nối manh mối để tìm tác phẩm.",
  "continue-writing":"Viết tiếp sáng tạo, không sao chép nguyên tác.",
  "change-perspective":"Kể lại từ góc nhìn khác và phân biệt với nguyên tác.",
  "duel-moc":"Đấu trí theo lượt với Mộc.",
  "speed-run":"Trả lời liên tiếp trong giới hạn thời gian.",
  "daily-challenge":"Thử thách năm lượt được cố định theo ngày.",
  "topic-play":"Chơi trong phạm vi chủ đề đã chọn.",
  "school-grade":"Ôn tập theo khối lớp có dữ liệu phù hợp.",
  "survival":"Tiếp tục cho đến khi trả lời sai.",
  "author-focus":"Chỉ chơi trong phạm vi một tác giả.",
  "work-focus":"Chỉ chơi trong phạm vi một tác phẩm."
};
const GROUP_LABELS = Object.fromEntries(GROUPS.map(group => [group.key, group.label]));
function element(tag, className = "", text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}
function formatAnswer(answer, activity) {
  if (answer == null) return "";
  if (activity.kind === "true-false") return answer === "true" ? "Đúng" : "Sai";
  if (activity.kind === "choice") return activity.options?.[answer] ? answer + ". " + activity.options[answer] : String(answer);
  if (Array.isArray(answer) && answer.length && typeof answer[0] === "object") return answer.map(pair => pair.work + " → " + pair.author).join("\n");
  if (Array.isArray(answer)) return answer.join(" → ");
  return String(answer);
}
export function initLiteratureGamesUI(MocAI) {
  const root = document.getElementById("view-games");
  if (!root) return false;
  const games = MocAI?.games;
  if (!games || typeof games.getModes !== "function") {
    const idle = document.getElementById("games-idle");
    if (idle) idle.textContent = "Năng lực trò chơi của Mộc chưa sẵn sàng.";
    return false;
  }
  const $ = id => document.getElementById(id);
  const modeList = $("games-mode-list"), groupFilters = $("games-group-filters"), modeSearch = $("games-mode-search");
  const config = $("games-config"), idle = $("games-idle"), sessionPanel = $("games-session");
  const scopeFields = $("games-scope-fields"), configMessage = $("games-config-message");
  const responsePanel = $("games-response"), feedback = $("games-feedback");
  const nextButton = $("games-next-button"), startButton = $("games-start-button"), finishButton = $("games-finish-button");
  const modes = games.getModes();
  let selectedMode = null, activeSessionId = null, activeActivity = null;
  let activeScore = 0, activeStreak = 0, activeRound = 1, currentGroup = "all", searchQuery = "", dailyCompleted = false;
  function showConfigMessage(message, isError = false) {
    configMessage.textContent = message || "";
    configMessage.classList.toggle("is-error", Boolean(isError));
  }
  function renderGroups() {
    groupFilters.replaceChildren();
    GROUPS.forEach(group => {
      const button = element("button", "games-group-button" + (currentGroup === group.key ? " is-active" : ""), group.label);
      button.type = "button"; button.setAttribute("aria-pressed", String(currentGroup === group.key));
      button.addEventListener("click", () => { currentGroup = group.key; renderGroups(); renderModes(); });
      groupFilters.append(button);
    });
  }
  function renderModes() {
    modeList.replaceChildren();
    const filtered = modes.filter(mode => {
      const groupMatches = currentGroup === "all" || mode.group === currentGroup;
      const text = (mode.name + " " + mode.key + " " + (MODE_HINTS[mode.key] || "")).toLocaleLowerCase("vi");
      return groupMatches && (!searchQuery || text.includes(searchQuery));
    });
    if (!filtered.length) { modeList.append(element("p", "games-no-results", "Không tìm thấy chế độ phù hợp.")); return; }
    filtered.forEach(mode => {
      const button = element("button", "games-mode-card" + (selectedMode?.key === mode.key ? " is-selected" : ""));
      button.type = "button"; button.setAttribute("aria-pressed", String(selectedMode?.key === mode.key));
      button.append(element("span", "games-mode-card-title", mode.id + " · " + mode.name),
        element("span", "games-mode-card-group", GROUP_LABELS[mode.group] || mode.group),
        element("span", "games-mode-card-hint", MODE_HINTS[mode.key] || "Chơi với dữ liệu được Mộc đối chiếu."));
      button.addEventListener("click", () => selectMode(mode)); modeList.append(button);
    });
  }
  function addScopeField(key, label, placeholder) {
    const wrapper = element("label", "games-field"), input = element("input");
    input.type = "text"; input.name = key; input.dataset.gameScope = key; input.placeholder = placeholder; input.autocomplete = "off";
    wrapper.append(element("span", "", label), input); scopeFields.append(wrapper);
  }
  function selectMode(mode) {
    if (activeSessionId) games.finish(activeSessionId);
    selectedMode = mode; activeSessionId = null; renderModes();
    $("games-config-title").textContent = mode.name;
    $("games-config-description").textContent = MODE_HINTS[mode.key] || "Mộc sẽ tạo lượt chơi từ dữ liệu đã có.";
    scopeFields.replaceChildren();
    if (mode.key === "topic-play") addScopeField("topic", "Chủ đề", "Ví dụ: tình yêu, quê hương...");
    if (mode.key === "school-grade") addScopeField("grade", "Khối lớp", "Ví dụ: 12");
    if (mode.key === "author-focus") addScopeField("author", "Tên tác giả", "Nhập tên tác giả trong danh mục");
    if (mode.key === "work-focus") addScopeField("workId", "ID tác phẩm", "Nhập ID tác phẩm trong danh mục");
    showConfigMessage(""); idle.hidden = true; sessionPanel.hidden = true; config.hidden = false;
  }
  function collectOptions() {
    const options = { mode: selectedMode.key, difficulty: $("games-difficulty").value };
    scopeFields.querySelectorAll("[data-game-scope]").forEach(input => {
      const value = input.value.trim();
      if (value) options[input.dataset.gameScope] = input.dataset.gameScope === "grade" ? Number(value) : value;
    });
    return options;
  }
  async function startGame() {
    if (!selectedMode || startButton.disabled) return;
    startButton.disabled = true; showConfigMessage("Mộc đang đối chiếu dữ liệu phù hợp...");
    try {
      const result = await games.start(collectOptions());
      if (!result?.ok) { showConfigMessage(result?.message || "Chưa đủ dữ liệu đã xác minh để tạo lượt chơi này.", true); return; }
      activeSessionId = result.sessionId; activeActivity = result.activity;
      activeScore = result.score || 0; activeStreak = result.streak || 0; activeRound = result.round || 1; dailyCompleted = false;
      config.hidden = true; idle.hidden = true; sessionPanel.hidden = false; renderActivity();
    } catch (error) { showConfigMessage(error?.message || "Không thể bắt đầu lượt chơi.", true); }
    finally { startButton.disabled = false; }
  }
  function updateSessionMeta() {
    $("games-session-mode").textContent = selectedMode?.name || "Trò chơi văn học";
    $("games-session-progress").textContent = selectedMode?.key === "daily-challenge" ? "Lượt " + activeRound + " / 5" : "Lượt " + activeRound;
    $("games-score").textContent = String(activeScore); $("games-streak").textContent = "Chuỗi: " + activeStreak;
  }
  function appendField(label, control) {
    const wrapper = element("label", "games-field");
    wrapper.append(element("span", "", label), control); responsePanel.append(wrapper);
  }
  function makeActionButton(label, onClick, className = "games-answer-button") {
    const button = element("button", className, label); button.type = "button"; button.addEventListener("click", onClick); return button;
  }
  function renderActivity() {
    updateSessionMeta(); $("games-prompt").textContent = activeActivity.prompt || "Mộc chưa tạo được nội dung cho lượt này.";
    responsePanel.replaceChildren(); feedback.replaceChildren(); feedback.className = "games-feedback";
    nextButton.hidden = true; nextButton.textContent = "Lượt tiếp theo"; dailyCompleted = false;
    if (activeActivity.kind === "choice") {
      Object.entries(activeActivity.options || {}).forEach(([key, value]) => responsePanel.append(makeActionButton(key + ". " + value, () => submitAnswer(key))));
    } else if (activeActivity.kind === "true-false") {
      responsePanel.append(makeActionButton("Đúng", () => submitAnswer("true")), makeActionButton("Sai", () => submitAnswer("false")));
    } else if (activeActivity.kind === "matching") {
      const works = activeActivity.interaction?.works || [], authors = activeActivity.interaction?.authors || [], selects = [];
      if (!works.length || !authors.length) { responsePanel.append(element("p", "games-no-results", "Thiếu dữ liệu ghép cặp cho lượt này.")); return; }
      works.forEach(work => {
        const select = element("select"); select.append(new Option("Chọn tác giả", ""));
        authors.forEach(author => select.append(new Option(author, author)));
        appendField(work, select); selects.push([work, select]);
      });
      responsePanel.append(makeActionButton("Nộp ghép cặp", () => submitAnswer(Object.fromEntries(selects.map(([work, select]) => [work, select.value])))));
    } else if (activeActivity.kind === "ordering") {
      const values = activeActivity.options || [], selects = [];
      values.forEach((value, index) => {
        const select = element("select"); select.append(new Option("Chọn sự kiện", ""));
        values.forEach(option => select.append(new Option(option, option)));
        appendField("Vị trí " + (index + 1), select); selects.push(select);
      });
      responsePanel.append(makeActionButton("Nộp thứ tự", () => submitAnswer(selects.map(select => select.value))));
    } else if (["short-answer", "fill-blank"].includes(activeActivity.kind)) {
      const input = element("input"); input.type = "text"; input.autocomplete = "off";
      input.placeholder = activeActivity.kind === "fill-blank" ? "Nhập từ còn thiếu..." : "Nhập câu trả lời...";
      input.addEventListener("keydown", event => { if (event.key === "Enter") submitAnswer(input.value); });
      appendField("Câu trả lời", input); responsePanel.append(makeActionButton("Trả lời", () => submitAnswer(input.value)));
    } else if (["creative-response", "conversation", "investigation"].includes(activeActivity.kind)) {
      const textarea = element("textarea"); textarea.rows = 4; textarea.placeholder = "Viết phản hồi để Mộc tiếp tục...";
      appendField("Phản hồi", textarea);
      responsePanel.append(makeActionButton("Gửi cho Mộc", async () => {
        const value = textarea.value.trim(); if (!value) { feedback.textContent = "Hãy nhập phản hồi trước khi gửi."; return; }
        const result = await games.respond(activeSessionId, value);
        if (!result?.ok) { feedback.textContent = result?.message || "Mộc chưa thể xử lý phản hồi này."; feedback.classList.add("is-error"); return; }
        const answer = result.response?.answer || result.response?.response || result.response || "Mộc đã nhận phản hồi.";
        feedback.textContent = typeof answer === "string" ? answer : JSON.stringify(answer);
        feedback.classList.add("is-success"); nextButton.hidden = false;
      }));
    } else responsePanel.append(element("p", "games-no-results", "Giao diện chưa hỗ trợ loại hoạt động này."));
  }
  async function submitAnswer(answer) {
    if (!activeSessionId) return;
    responsePanel.querySelectorAll("button").forEach(button => { button.disabled = true; });
    const result = await games.submit(activeSessionId, answer);
    if (!result?.ok) {
      feedback.textContent = result?.message || "Không thể ghi nhận câu trả lời."; feedback.classList.add("is-error");
      responsePanel.querySelectorAll("button").forEach(button => { button.disabled = false; }); return;
    }
    activeScore = result.score ?? activeScore; activeStreak = result.streak ?? activeStreak;
    const correct = Boolean(result.correct); feedback.replaceChildren();
    feedback.append(element("strong", correct ? "is-correct" : "is-incorrect", correct ? "Chính xác" : "Chưa chính xác"));
    if (result.answer != null) feedback.append(element("p", "games-answer-reveal", "Đáp án: " + formatAnswer(result.answer, activeActivity)));
    if (result.explanation) feedback.append(element("p", "games-explanation", result.explanation));
    if (activeActivity.interaction?.duel) {
      const selectedText = activeActivity.options?.[answer] || String(answer);
      const duelReply = await games.respond(activeSessionId, "Tôi chọn " + answer + ": " + selectedText + ". Kết quả chấm của lượt này là " + (correct ? "đúng" : "chưa đúng") + ". Hãy phản hồi dựa trên bằng chứng.");
      const mocAnswer = duelReply?.response?.answer || duelReply?.response?.response || duelReply?.response;
      if (duelReply?.ok && mocAnswer) feedback.append(element("p", "games-moc-reply", "Mộc: " + (typeof mocAnswer === "string" ? mocAnswer : JSON.stringify(mocAnswer))));
      else if (!duelReply?.ok) feedback.append(element("p", "games-explanation", "Mộc chưa thể phản hồi lượt đấu này."));
    }
    feedback.classList.add(correct ? "is-success" : "is-error"); nextButton.hidden = false; updateSessionMeta();
  }
  async function nextRound() {
    if (!activeSessionId) return;
    if (dailyCompleted) { finishGame(); return; }
    nextButton.disabled = true;
    try {
      const result = await games.next(activeSessionId);
      if (result?.complete) {
        activeScore = result.score ?? activeScore; feedback.textContent = "Hoàn thành thử thách ngày. Tổng điểm: " + activeScore + ".";
        feedback.className = "games-feedback is-success"; nextButton.textContent = "Kết thúc"; dailyCompleted = true; updateSessionMeta(); return;
      }
      if (!result?.ok) { feedback.textContent = result?.message || "Chưa thể chuyển lượt."; feedback.classList.add("is-error"); return; }
      activeActivity = result.activity; activeRound = result.round || activeRound + 1;
      activeScore = result.score ?? activeScore; activeStreak = result.streak ?? activeStreak; renderActivity();
    } finally { nextButton.disabled = false; }
  }
  function finishGame() {
    if (activeSessionId) games.finish(activeSessionId);
    activeSessionId = null; activeActivity = null; sessionPanel.hidden = true; config.hidden = false;
    showConfigMessage("Lượt chơi đã kết thúc. Điểm đạt được: " + activeScore + ".");
  }
  modeSearch.addEventListener("input", () => { searchQuery = modeSearch.value.trim().toLocaleLowerCase("vi"); renderModes(); });
  startButton.addEventListener("click", startGame); nextButton.addEventListener("click", nextRound); finishButton.addEventListener("click", finishGame);
  renderGroups(); renderModes(); return true;
}
