const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const test = require("node:test");
const ts = require("typescript");

test("schedule tabs share pending reads, refresh after a save, and isolate accounts and tournaments", async () => {
    const requests = [];
    const modules = {
        "@/config/site": {siteConfig: {backend_url: "https://example.test"}},
        "./tournament_drafts": {getDraftSection: async (name, section) => {
            requests.push([name, section]);
            return {data: []};
        }},
        "./tournament_draw": {requestDraw: async () => ({revision: 1})},
        "./tournament_management": {resolveManagedTournament: async (uid, name) => ({uid, name})},
    };
    const src = readFileSync(require.resolve("../lib/schedule_workspace.ts"), "utf8");
    const js = ts.transpileModule(src, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
    const api = {};
    new Function("exports", "require", "fetch", js)(api, key => modules[key], async () => ({ok: true, json: async () => ({players: []})}));
    const user = {uid: 10};
    const workspace = api.scheduleWorkspace(user, "Cup");
    const round = workspace.round();
    const games = workspace.scheduler();
    assert.equal(api.scheduleWorkspace(user, "Cup").scheduler(), games);
    await Promise.all([round, games]);
    assert.deepEqual(requests, [["Cup", "rounds"], ["Cup", "meta"], ["Cup", "schedule"]]);

    api.invalidateScheduleWorkspace("Cup");
    const updated = api.scheduleWorkspace(user, "Cup").round();
    assert.notEqual(updated, round);
    assert.equal((await updated).managedTournament.uid, 10);
    assert.equal((await api.scheduleWorkspace({uid: 20}, "Cup").round()).managedTournament.uid, 20);
    assert.equal((await api.scheduleWorkspace(user, "Other").round()).managedTournament.name, "Other");
});
