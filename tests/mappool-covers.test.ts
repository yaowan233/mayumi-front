import assert from "node:assert/strict";
import test from "node:test";
import {POST} from "../app/api/beatmap-preview/covers/route.ts";
import {coverMapIds, fetchCoverSets} from "../lib/mappool-covers.ts";

test("only the current round's distinct, valid map IDs are queried after edits", () => {
    const map = {tournament_name: "Cup", stage_name: "Finals", map_id: 3271023};
    const maps = [map, {...map}, {...map, stage_name: "QF", map_id: 1}, {...map, map_id: 0}];
    assert.equal(coverMapIds(maps, "Finals"), "3271023");
    maps[0].map_id = 42;
    assert.equal(coverMapIds(maps, "Finals"), "42,3271023");
    assert.equal(coverMapIds(maps, undefined), "");
});

test("a large import is split into batches and a failed batch leaves other covers intact", async t => {
    const batches: number[][] = [];
    t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
        assert.equal(url, "/api/beatmap-preview/covers");
        const ids = JSON.parse(String(init.body));
        batches.push(ids);
        return ids[0] === 1 ? new Response(null, {status: 503}) : Response.json({51: 510});
    });
    const ids = Array.from({length: 51}, (_, index) => index + 1);
    assert.deepEqual(await fetchCoverSets(ids.join(",")), {51: 510});
    assert.deepEqual(batches, [ids.slice(0, 50), [51]]);
});

const request = (ids: unknown) => new Request("http://localhost/api/beatmap-preview/covers", {
    method: "POST", body: JSON.stringify(ids),
});

test("invalid and oversized cover lookups never contact osu!", async t => {
    const upstream = t.mock.method(globalThis, "fetch", async () => {throw new Error("unexpected request");});
    for (const ids of [null, [], [0], [-1], ["3"], [1.1], [Number.MAX_SAFE_INTEGER + 1], Array(51).fill(1)]) {
        assert.equal((await POST(request(ids))).status, 400);
    }
    assert.equal(upstream.mock.callCount(), 0);
});

test("the editor receives only matched map-to-set IDs, with cached results for repeated lookups", async t => {
    const env = {...process.env, NEXT_PUBLIC_CLIENT_ID: "test", CLIENT_SECRET: "test", OSU_METADATA_PROXY_URL: ""};
    t.mock.property(process, "env", env);
    const upstream = t.mock.method(globalThis, "fetch", async (input: URL | string) => {
        if (String(input).endsWith("/oauth/token")) return Response.json({access_token: "test", expires_in: 300});
        assert.deepEqual(new URL(input).searchParams.getAll("ids[]"), ["3271023", "42"]);
        return Response.json({beatmaps: [
            {id: 3271023, beatmapset_id: 1561114, version: "Test", beatmapset: {title: "Song", artist: "Artist"}},
            {id: 42, beatmapset_id: -1},
        ]});
    });
    for (let i = 0; i < 2; i++) {
        const response = await POST(request([3271023, 42, 3271023]));
        assert.deepEqual(await response.json(), {3271023: 1561114});
    }
    assert.equal(upstream.mock.callCount(), 2);
});
