const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const test = require("node:test");
const {renderToStaticMarkup} = require("react-dom/server");
const ts = require("typescript");

const source = readFileSync(require.resolve("../components/staff_applications.tsx"), "utf8");
const compiled = ts.transpileModule(source, {compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
}}).outputText;
const mocks = {
    "@/components/language": require("./helpers/locale.cjs"),
    "@/lib/datetime": require("../lib/datetime.ts"),
    "@heroui/react": {EmptyState: "p"},
};
const components = {};
new Function("require", "exports", compiled)(id => mocks[id] ?? require(id), components);

test("history shows the submitted QQ for each review of the same applicant", () => {
    const common = {uid: 200, name: "Applicant", reviewedAt: "2026-12-07T00:00:00"};
    const records = [
        {...common, revision: "second", qqNumber: "001234", acceptedRoles: ["referee"]},
        {...common, revision: "first", qqNumber: "567890", acceptedRoles: []},
    ];
    const html = renderToStaticMarkup(components.StaffApplicationHistory({records}));
    assert.match(html, /001234/);
    assert.match(html, /567890/);
    assert.match(html, /裁判/);
    assert.match(html, /已处理/);
    assert.doesNotMatch(html, /<button/);
});
