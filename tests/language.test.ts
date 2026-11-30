import assert from "node:assert/strict";
import test from "node:test";
import {parseLocale, translator} from "../lib/i18n/messages.ts";
import english from "../lib/i18n/en.json" with {type: "json"};

test("new and invalid language preferences keep the Chinese interface", () => {
    for (const value of [undefined, "", "zh-CN", "other"]) assert.equal(parseLocale(value), "zh-CN");
    assert.equal(parseLocale("en"), "en");
});

test("locale-specific messages preserve interpolated names, counts and unknown text", () => {
    const en = translator("en");
    const zh = translator("zh-CN");
    assert.equal(en("谱面推荐"), "Beatmap recommendations");
    assert.equal(zh("谱面推荐"), "谱面推荐");
    assert.equal(en("确认要通过比赛 \"{0}\" 吗？", "工作人员"), "Approve tournament “工作人员”?");
    assert.equal(en("共 {0} 个赛事，当前显示 {1} 个", 12, 3), "Showing 3 of 12 tournaments");
    assert.equal(en("Example Cup 2026"), "Example Cup 2026");
    assert.equal(en.feedback("保存失败：具体说明"), "Save failed: 具体说明");
    assert.equal(en.feedback("加载失败（HTTP 503），请稍后重试"), "Could not load (HTTP 503). Try again later.");
    assert.equal(en.feedback("2人实绩"), "2 reference players");
});

test("every English message preserves its source placeholders", () => {
    const fields = (value: string) => [...new Set(value.match(/\{\d+\}/g) ?? [])].sort();
    for (const [source, translation] of Object.entries(english)) {
        assert.ok(translation.trim());
        assert.deepEqual(fields(translation), fields(source), source);
    }
});
