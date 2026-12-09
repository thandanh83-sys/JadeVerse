const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);

function parseAttributes(source) {
    const attributes = Object.create(null);
    const pattern = /([^\\s=/>]+)(?:\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>\`]+)))?/gu;
    let match;
    while ((match = pattern.exec(source))) {
        const name = match[1].toLowerCase();
        if (!(name in attributes)) attributes[name] = match[2] ?? match[3] ?? match[4] ?? "";
    }
    return attributes;
}

function tokenizeHtml(html) {
    const tokens = [];
    const pattern = /<!--[\\s\\S]*?-->|<![^>]*>|<\\/??([a-zA-Z][\\w:-]*)\\b([^>]*)>/gu;
    let match;
    while ((match = pattern.exec(html))) {
        const raw = match[0];
        if (raw.startsWith("<!--") || raw.startsWith("<!")) continue;
        const closing = /^<\\//u.test(raw);
        const name = match[1].toLowerCase();
        if (closing) tokens.push({ type: "close", name });
        else {
            const attrText = match[2].replace(/\\/?>$/u, "");
            tokens.push({ type: "open", name, attrs: parseAttributes(attrText), selfClosing: /\\/\\s*>$/u.test(raw) });
        }
    }
    return tokens;
}

const GENERIC_LINK_TEXT = new Set(["click here", "here", "read more", "more", "learn more", "link"]);
const LANDMARK_TAGS = new Set(["main", "nav", "header", "footer", "aside"]);
const LANDMARK_ROLES = new Set(["banner", "complementary", "contentinfo", "main", "navigation", "region", "search"]);

export function auditAccessibility({ html, level = "AA" } = {}) {
    if (typeof html !== "string" || !html.trim()) throw new TypeError("html is required");
    if (html.length > 2_000_000) throw new RangeError("html exceeds the 2 MB limit");
    if (!["A", "AA", "AAA"].includes(level)) throw new TypeError("level must be A, AA or AAA");

    const tokens = tokenizeHtml(html);
    const findings = [];
    const anchorNames = [...html.matchAll(/<a\\b([^>]*)>([\\s\\S]*?)<\\/a>/giu)].map(match => {
        const attrs = parseAttributes(match[1]);
        const text = match[2].replace(/<[^>]*>/gu, " ").replace(/&nbsp;|&#160;/giu, " ").replace(/&amp;/giu, "&").replace(/\\s+/gu, " ").trim();
        return (attrs["aria-label"] || text || attrs.title || "").trim().toLowerCase();
    });
    let anchorIndex = 0;
    const ids = new Set();
    const labelsFor = new Set();
    const wrappedLabelDepth = [];
    const controls = [];
    const headings = [];
    const landmarks = [];
    let htmlLang = false;
    let mainCount = 0;
    let elementCount = 0;

    const add = (rule, severity, wcag, message, remediation, element = null) => {
        findings.push({ rule, severity, wcag, message, remediation, element });
    };

    for (const token of tokens) {
        if (token.type === "close") {
            if (token.name === "label") wrappedLabelDepth.pop();
            continue;
        }
        elementCount++;
        const { name, attrs } = token;
        const id = attrs.id?.trim();
        if (id) {
            if (ids.has(id)) add("duplicate-id", "warning", "4.1.2", `ID "${id}" bị lặp.`, "Đặt ID duy nhất cho từng phần tử.", name);
            ids.add(id);
        }
        if (name === "html" && attrs.lang?.trim()) htmlLang = true;
        if (name === "img" && !Object.prototype.hasOwnProperty.call(attrs, "alt")) {
            add("image-alt-missing", "critical", "1.1.1", "Ảnh thiếu thuộc tính alt.", "Thêm mô tả thay thế; dùng alt=\"\" nếu ảnh chỉ mang tính trang trí.", name);
        }
        if (/^h[1-6]$/u.test(name)) headings.push({ level: Number(name[1]), name });
        if (name === "label" && attrs.for?.trim()) labelsFor.add(attrs.for.trim());
        if (name === "label" && !attrs.for?.trim()) wrappedLabelDepth.push(true);
        if (["input", "select", "textarea"].includes(name) && !["hidden", "submit", "button", "reset", "image"].includes((attrs.type || "").toLowerCase())) {
            controls.push({ id: id || null, name, type: attrs.type || null, ariaLabel: Boolean(attrs["aria-label"]?.trim()), ariaLabelledby: Boolean(attrs["aria-labelledby"]?.trim()), wrapped: wrappedLabelDepth.length > 0 });
        }
        if (name === "a") {
            const textContent = anchorNames[anchorIndex++] || (attrs["aria-label"] || attrs.title || "").trim().toLowerCase();
            if (GENERIC_LINK_TEXT.has(textContent)) add("generic-link-name", "warning", "2.4.4", `Liên kết có tên chung chung "${textContent}".`, "Dùng tên mô tả đích đến hoặc mục đích liên kết.", name);
        }
        if (attrs.tabindex != null && /^\\+?\\d+$/u.test(attrs.tabindex.trim()) && Number(attrs.tabindex) > 0) {
            add("positive-tabindex", "warning", "2.4.3", "tabindex dương có thể làm sai thứ tự điều hướng bàn phím.", "Ưu tiên thứ tự DOM tự nhiên và tabindex=0 hoặc -1.", name);
        }
        if (attrs.role && LANDMARK_ROLES.has(attrs.role.toLowerCase())) landmarks.push({ tag: name, role: attrs.role.toLowerCase() });
        if (LANDMARK_TAGS.has(name) && !(name === "header" || name === "footer") || name === "header" || name === "footer") landmarks.push({ tag: name, role: null });
        if (name === "main" || attrs.role?.toLowerCase() === "main") mainCount++;
        if (attrs["aria-hidden"] === "true" && attrs.focusable === "true") {
            add("aria-hidden-focusable", "critical", "4.1.2", "Phần tử focusable bị ẩn khỏi cây trợ năng.", "Không đặt aria-hidden=true trên phần tử có thể nhận focus hoặc phần tử chứa nó.", name);
        }
    }

    if (!htmlLang) add("document-language-missing", "critical", "3.1.1", "Phần tử html thiếu thuộc tính lang.", "Đặt lang bằng ngôn ngữ chính của tài liệu.", "html");
    let previous = 0;
    for (const heading of headings) {
        if (previous && heading.level > previous + 1) {
            add("heading-level-skipped", "warning", "1.3.1", `Cấp tiêu đề nhảy từ h${previous} sang h${heading.level}.`, "Duy trì thứ bậc tiêu đề tuần tự; không chọn cấp chỉ vì kích thước chữ.", heading.name);
        }
        previous = heading.level;
    }
    for (const control of controls) {
        if (!control.ariaLabel && !control.ariaLabelledby && !control.wrapped && !(control.id && labelsFor.has(control.id))) {
            add("form-control-unlabeled", "critical", "3.3.2", "Điều khiển biểu mẫu chưa có nhãn liên kết được phát hiện tĩnh.", "Thêm label for trỏ đến ID hoặc aria-label/aria-labelledby có ý nghĩa.", control.name);
        }
    }
    if (mainCount === 0) add("main-landmark-missing", "warning", "1.3.1", "Không tìm thấy landmark main.", "Đánh dấu vùng nội dung chính bằng phần tử main hoặc role=main.", "document");
    if (mainCount > 1) add("multiple-main-landmarks", "warning", "1.3.1", "Có nhiều hơn một landmark main.", "Chỉ để một main hiển thị trong cùng một tài liệu.", "document");

    const severityRank = { critical: 1, warning: 2, info: 3 };
    const levelRank = { A: 1, AA: 2, AAA: 3 };
    const filtered = findings.filter(item => {
        const required = item.severity === "critical" ? 1 : item.severity === "warning" ? 2 : 3;
        return required <= levelRank[level];
    });
    filtered.sort((a, b) => severityRank[a.severity] - severityRank[b.severity] || a.rule.localeCompare(b.rule));
    return {
        ok: true,
        skill: "a11y-audit",
        standard: "WCAG 2.1 static source checks",
        targetLevel: level,
        elementCount,
        landmarkCount: landmarks.length,
        findings: filtered,
        findingCount: filtered.length,
        criticalCount: filtered.filter(item => item.severity === "critical").length,
        warningCount: filtered.filter(item => item.severity === "warning").length,
        limitations: [
            "Chỉ quét HTML nguồn được cung cấp; không thấy DOM do JavaScript tạo ra hoặc trạng thái render thực tế.",
            "Không thay thế kiểm thử bàn phím, trình đọc màn hình, kiểm thử người dùng hoặc đánh giá WCAG đầy đủ.",
            "Kiểm tra nhãn biểu mẫu và nội dung liên kết là phân tích tĩnh có thể cần xác nhận thủ công."
        ],
        conformanceClaim: false
    };
}

function parseColor(value) {
    const input = String(value || "").trim().toLowerCase();
    const short = /^#([0-9a-f]{3})$/u.exec(input);
    const long = /^#([0-9a-f]{6})$/u.exec(input);
    const rgb = /^rgba?\\(\\s*(\\d{1,3})\\s*,\\s*(\\d{1,3})\\s*,\\s*(\\d{1,3})(?:\\s*,\\s*(?:0|1|0?\\.\\d+))?\\s*\\)$/u.exec(input);
    let values = null;
    if (short) values = short[1].split("").map(char => parseInt(char + char, 16));
    else if (long) values = [0, 2, 4].map(index => parseInt(long[1].slice(index, index + 2), 16));
    else if (rgb) values = rgb.slice(1, 4).map(Number);
    if (!values || values.some(channel => !Number.isInteger(channel) || channel < 0 || channel > 255)) return null;
    return values;
}
function luminance(rgb) {
    const channels = rgb.map(value => {
        const channel = value / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}
export function checkColorContrast({ foreground, background, largeText = false, level = "AA" } = {}) {
    const fg = parseColor(foreground), bg = parseColor(background);
    if (!fg || !bg) throw new TypeError("foreground and background must be #RGB, #RRGGBB or rgb() colors");
    if (typeof largeText !== "boolean" || !["AA", "AAA"].includes(level)) throw new TypeError("invalid contrast options");
    const l1 = luminance(fg), l2 = luminance(bg);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    const threshold = level === "AAA" ? (largeText ? 4.5 : 7) : (largeText ? 3 : 4.5);
    return {
        ok: true, skill: "a11y-audit", foreground, background,
        contrastRatio: Number(ratio.toFixed(3)), requiredRatio: threshold,
        passes: ratio >= threshold, level, largeText,
        limitation: "Kết quả chỉ đúng với hai màu đầu vào; không tự xử lý opacity, ảnh nền, gradient, màu kế thừa hoặc CSS variables."
    };
}

export function auditCssContrast({ css, level = "AA" } = {}) {
    if (typeof css !== "string" || !css.trim()) throw new TypeError("css is required");
    if (css.length > 1_000_000) throw new RangeError("css exceeds the 1 MB limit");
    if (!["AA", "AAA"].includes(level)) throw new TypeError("level must be AA or AAA");
    const findings = [];
    const rules = css.match(/[^{}]+\\{[^{}]*\\}/gu) || [];
    for (const rule of rules) {
        const selector = rule.slice(0, rule.indexOf("{")).trim();
        const body = rule.slice(rule.indexOf("{") + 1, rule.lastIndexOf("}"));
        const foreground = /(?:^|;)\\s*color\\s*:\\s*([^;!]+)(?:;|$)/iu.exec(body)?.[1]?.trim();
        const background = /(?:^|;)\\s*background-color\\s*:\\s*([^;!]+)(?:;|$)/iu.exec(body)?.[1]?.trim()
            || /(?:^|;)\\s*background\\s*:\\s*(#[0-9a-f]{3,8}|rgba?\\([^)]*\\)|[a-z]+)(?:\\s|;|$)/iu.exec(body)?.[1]?.trim();
        if (!foreground || !background) continue;
        try {
            const result = checkColorContrast({ foreground, background, level });
            findings.push({ selector, ...result });
        } catch {
            findings.push({ selector, status: "unresolved-color", foreground, background, passes: null });
        }
    }
    return {
        ok: true, skill: "a11y-audit", level, rulesChecked: findings.length,
        findings, failingCount: findings.filter(item => item.passes === false).length,
        unresolvedCount: findings.filter(item => item.passes === null).length,
        limitation: "Chỉ ghép color và background được khai báo trong cùng một rule CSS; không phân giải cascade, inheritance, variables, gradients hoặc ảnh nền."
    };
}

export function runAccessibilityAudit(input = {}) {
    if (!isRecord(input)) throw new TypeError("input must be an object");
    const htmlResult = input.html == null ? null : auditAccessibility({ html: input.html, level: input.level || "AA" });
    const cssResult = input.css == null ? null : auditCssContrast({ css: input.css, level: input.level === "AAA" ? "AAA" : "AA" });
    if (!htmlResult && !cssResult && !(input.foreground && input.background)) {
        throw new TypeError("provide html, css, or foreground and background colors");
    }
    const contrastResult = input.foreground && input.background
        ? checkColorContrast({ foreground: input.foreground, background: input.background, largeText: input.largeText === true, level: input.level === "AAA" ? "AAA" : "AA" })
        : null;
    return { ok: true, skill: "a11y-audit", html: htmlResult, css: cssResult, contrast: contrastResult };
}
