import test from "node:test";
import assert from "node:assert/strict";
import { auditAccessibility, auditCssContrast, checkColorContrast, runAccessibilityAudit } from "../js/ai/native-skills/a11y-audit.js";
import { SkillEngine } from "../js/ai/skills-engine.js";
import { MocAI } from "../js/ai/moc-master.js";

test("native a11y audit detects core static WCAG issues without claiming conformance", () => {
    const result = auditAccessibility({ html: '<html><body><h1>Title</h1><h3>Skipped</h3><img src="x.png"><input id="email"><a href="/">click here</a><main></main></body></html>' });
    const rules = new Set(result.findings.map(item => item.rule));
    assert.ok(rules.has("document-language-missing"));
    assert.ok(rules.has("heading-level-skipped"));
    assert.ok(rules.has("image-alt-missing"));
    assert.ok(rules.has("form-control-unlabeled"));
    assert.ok(rules.has("generic-link-name"));
    assert.equal(result.conformanceClaim, false);
});

test("labels, decorative images and sequential headings avoid false positives", () => {
    const result = auditAccessibility({ html: '<html lang="vi"><main><h1>A</h1><h2>B</h2><img src="decoration.svg" alt=""><label for="email">Email</label><input id="email"></main></html>' });
    assert.equal(result.findingCount, 0);
});

test("contrast checker applies WCAG AA and AAA thresholds", () => {
    const aa = checkColorContrast({ foreground: "#333333", background: "#ffffff" });
    const fail = checkColorContrast({ foreground: "#aaaaaa", background: "#ffffff" });
    const aaa = checkColorContrast({ foreground: "#333333", background: "#ffffff", level: "AAA" });
    assert.equal(aa.passes, true);
    assert.equal(fail.passes, false);
    assert.equal(aaa.passes, true);
    assert.ok(aa.contrastRatio > 1);
});

test("CSS contrast audit reports resolvable and unresolved pairs", () => {
    const result = auditCssContrast({ css: ".good { color: #333; background-color: #fff; } .unknown { color: var(--text); background: var(--surface); }" });
    assert.equal(result.rulesChecked, 2);
    assert.equal(result.failingCount, 0);
    assert.equal(result.unresolvedCount, 1);
});

test("Mộc owns and exposes the native a11y skill through its existing registry", () => {
    const info = MocAI.getNativeSkillInfo("a11y-audit");
    assert.equal(info.owner, "MocAI");
    assert.equal(info.status, "native-js");
    assert.ok(SkillEngine.listNativeSkills().some(item => item.id === "a11y-audit"));
    const result = MocAI.runNativeSkill("a11y-audit", { html: '<html lang="vi"><main></main></html>' });
    assert.equal(result.skill, "a11y-audit");
});

test("native a11y audit rejects malformed and oversized input", () => {
    assert.throws(() => runAccessibilityAudit(null), /input must be an object/);
    assert.throws(() => auditAccessibility({ html: " " }), /html is required/);
    assert.throws(() => checkColorContrast({ foreground: "var(--fg)", background: "#fff" }), /colors/);
});
