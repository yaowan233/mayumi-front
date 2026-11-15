import assert from "node:assert/strict";
import test from "node:test";
import {expandMatchPossibilities, scheduleDisplaySides, sortSchedulesByTime} from "../lib/schedule_possibilities.ts";

test("reset matches reverse both participants and scores without affecting ordinary matches", () => {
    const clown = {name: "ClownCirisame", uid: [1], avatar_url: "clown"};
    const strlantian = {name: "STRlantian", uid: [2], avatar_url: "strlantian"};
    const match = {draw_match_id: "M63", is_conditional: true, team1: clown, team2: strlantian,
        team1_score: 2, team2_score: 6};
    assert.deepEqual(scheduleDisplaySides(match), [
        {team: strlantian, placeholder: undefined, score: 6},
        {team: clown, placeholder: undefined, score: 2},
    ]);
    assert.equal(scheduleDisplaySides({...match, is_conditional: false})[0].team, clown);
    const otherReset = {...match, draw_match_id: "different-reset"};
    assert.equal(scheduleDisplaySides(otherReset)[0].team, strlantian);
    const pending = scheduleDisplaySides({is_conditional: true, team1: null, team2: null,
        team1_placeholder: "首场败者", team2_placeholder: "首场胜者"});
    assert.deepEqual(pending.map(side => side.placeholder), ["首场胜者", "首场败者"]);
    assert.equal(match.team1, clown);
});

test("each candidate card gets its actual participant avatar and independent time", () => {
    const a = {name: "A", uid: [1], avatar_url: "https://a.ppy.sh/1"};
    const b = {name: "B", uid: [2], avatar_url: "https://a.ppy.sh/2"};
    const c = {name: "C", uid: [3], avatar_url: "https://a.ppy.sh/3"};
    const match = {datetime: null, team1: a, team2: null, possible_pairings: [
        {team1: "A", team2: "B", team1_info: a, team2_info: b, match_time: "2026-10-17T10:00:00Z"},
        {team1: "A", team2: "C", team1_info: a, team2_info: c, match_time: "2026-10-17T12:00:00Z"},
    ]};
    const cards = expandMatchPossibilities([match]);
    assert.deepEqual(cards.map(card => card.team2), [b, c]);
    assert.deepEqual(cards.map(card => card.datetime), match.possible_pairings.map(pair => pair.match_time));
    assert.equal(match.team2, null);
});

test("known second seat and unknown placeholders survive missing candidate metadata", () => {
    const b = {name: "B", uid: [2], avatar_url: "https://a.ppy.sh/2"};
    const match = {datetime: "2026-10-17T10:00:00Z", team1: null, team2: b,
        possible_pairings: [{team1: "A", team2: "B", match_time: null}]};
    const [card] = expandMatchPossibilities([match]);
    assert.equal(card.team1, null);
    assert.equal(card.team2, b);
    assert.equal(card.datetime, null);
    const future = {...match, possible_pairings: []};
    assert.equal(expandMatchPossibilities([future])[0], future);
});

test("loser matches sort by each expanded candidate time across different matches", () => {
    const matches = [
        {match_id: "actual", is_winner_bracket: false, datetime: "2026-10-17T12:00:00Z", team1: null, team2: null},
        {match_id: "candidate", is_winner_bracket: false, datetime: null, team1: null, team2: null,
            possible_pairings: [
                {team1: "A", team2: "B", match_time: "2026-10-17T14:00:00Z"},
                {team1: "A", team2: "C", match_time: "2026-10-17T10:00:00Z"},
            ]},
    ];
    const cards = expandMatchPossibilities(matches).filter(match => !match.is_winner_bracket);
    assert.deepEqual(cards.map(card => card.datetime), [
        "2026-10-17T10:00:00Z", "2026-10-17T12:00:00Z", "2026-10-17T14:00:00Z",
    ]);
    assert.equal(matches[0].match_id, "actual");
    assert.equal(matches[1].possible_pairings?.[0].team2, "B");
});

test("time sorting compares instants, preserves ties and puts unset or invalid times last", () => {
    const items = [
        {id: "unset", time: null},
        {id: "offset", time: "2026-10-17T18:00:00+08:00"},
        {id: "earlier", time: "2026-10-17T09:00:00Z"},
        {id: "legacy-tie", time: "2026-10-17 10:00:00"},
        {id: "invalid", time: "invalid"},
    ];
    assert.deepEqual(sortSchedulesByTime(items, item => item.time).map(item => item.id),
        ["earlier", "offset", "legacy-tie", "unset", "invalid"]);
    assert.equal(items[0].id, "unset");
});
