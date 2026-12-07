const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const test = require("node:test");
const ts = require("typescript");

test("a refresh or an earlier save finishing does not replace a newer local edit", () => {
    let edit;
    const hooks = {useState: () => [edit, action => {edit = action(edit);} ]};
    const source = readFileSync(require.resolve("../lib/use_management_resource.ts"), "utf8");
    const compiled = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS}}).outputText;
    const api = {};
    new Function("require", "exports", compiled)(name => name === "react" ? hooks : {}, api);

    const server = {name: "old"};
    const refreshed = {name: "new from server"};
    const submitted = {name: "first edit"};
    const latest = {name: "second edit"};
    api.useEditBuffer(server).update(submitted);
    const editor = api.useEditBuffer(refreshed);
    assert.equal(editor.value, submitted);
    editor.update(latest);
    editor.finishEdit(submitted);
    assert.equal(api.useEditBuffer(refreshed).value, latest);
    editor.finishEdit(latest);
    assert.equal(api.useEditBuffer(refreshed).value, refreshed);
});
