const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const test = require("node:test");
const {renderToStaticMarkup} = require("react-dom/server");
const ts = require("typescript");
const routes = require("../lib/tournament_routes.ts");

function loadModule(path, mocks) {
    const source = readFileSync(require.resolve(path), "utf8");
    const {outputText} = ts.transpileModule(source, {compilerOptions: {
        jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
    }});
    const exports = {};
    new Function("exports", "require", outputText)(exports, id =>
        id === "@/lib/tournament_routes" ? routes : mocks[id] ?? require(id));
    return exports;
}

const tournamentNames = ["SUC 2026", "春季杯 100%", "Cup%20Final", "A+B & C/#?"];

test("draw editor receives the original name and the return link encodes a single segment", async () => {
    let editorName;
    const {default: DrawPage} = loadModule("../app/(home)/tournament-management/[tournament]/draw/page.tsx", {
        "@/lib/i18n/server": {getTranslations: async () => text => text},
        "@/components/draw_management": {DrawManagement: ({tournamentName}) => {
            editorName = tournamentName;
            return null;
        }},
    });
    for (const name of tournamentNames) {
        const tournament = encodeURIComponent(name);
        const html = renderToStaticMarkup(await DrawPage({params: Promise.resolve({tournament})}));
        assert.equal(editorName, name);
        assert.ok(html.includes(`href="/tournament-management/${tournament}"`));
        assert.ok(html.includes(name.replaceAll("&", "&amp;") + " ·"));
    }
});

test("public schedule links, API queries and the schedule editor agree on the tournament", () => {
    let segment;
    const requests = [];
    const resources = loadModule("../lib/use_browser_resource.ts", {
        "next/navigation": {useParams: () => ({tournament: segment})},
        react: {useContext: () => ({isLoading: false})},
        "@/app/user_context": {},
        "@/config/site": {siteConfig: {backend_url: "https://example.test"}},
        "@/lib/client-api": require("../lib/client-api.ts"),
        swr: ([url]) => {
            requests.push(new URL(url));
            return {isLoading: false};
        },
    });
    const {default: SchedulePage} = loadModule("../app/tournaments/[tournament]/schedule/page.tsx", {
        "@/lib/use_browser_resource": resources,
        "@/components/schedule_comp": {ScheduleComp: () => null},
        "@/components/page_skeleton": {},
        "@/components/tournament_load_error": {},
    });
    for (const name of tournamentNames) {
        segment = encodeURIComponent(name);
        assert.equal(routes.tournamentPath(name), `/tournaments/${segment}`);
        requests.length = 0;
        assert.equal(SchedulePage().props.tournament_name, name);
        assert.deepEqual(requests.map(url => url.pathname), ["/api/schedule", "/api/players"]);
        for (const url of requests) assert.deepEqual([...url.searchParams], [["tournament_name", name]]);
    }
});
