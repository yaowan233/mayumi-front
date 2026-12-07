import type {Me} from "@/app/actions";
import type {TournamentRoundInfo} from "@/app/(home)/tournament-management/[tournament]/round/page";
import type {Schedule} from "@/app/(home)/tournament-management/[tournament]/scheduler/page";
import type {TournamentPlayers} from "@/app/tournaments/[tournament]/participants/page";
import type {TournamentInfo} from "@/components/homepage";
import {siteConfig} from "@/config/site";
import {getDraftSection} from "./tournament_drafts";
import {requestDraw, type DrawManagementResponse} from "./tournament_draw";
import {resolveManagedTournament} from "./tournament_management";

export type ScheduleTab = "round" | "scheduler" | "draw";

function recentRead<T>(load: () => Promise<T>) {
    let cached: {promise: Promise<T>; expires: number} | undefined;
    return () => {
        if (cached && Date.now() < cached.expires) return cached.promise;
        const promise = load();
        cached = {promise, expires: Date.now() + 10_000};
        void promise.catch(() => { if (cached?.promise === promise) cached = undefined; });
        return promise;
    };
}

function makeWorkspace(user: Me, name: string) {
    const common = recentRead(async () => {
        const [managedTournament, roundDraft, metaDraft] = await Promise.all([
            resolveManagedTournament(user.uid, name),
            getDraftSection<TournamentRoundInfo[]>(name, "rounds"),
            getDraftSection<TournamentInfo>(name, "meta"),
        ]);
        return {managedTournament, roundDraft, metaDraft};
    });
    const scheduler = recentRead(async () => {
        const [base, scheduleDraft, players] = await Promise.all([
            common(),
            getDraftSection<Schedule[]>(name, "schedule"),
            fetch(`${siteConfig.backend_url}/api/players?tournament_name=${encodeURIComponent(name)}`).then(response => {
                if (!response.ok) throw new Error("加载数据失败");
                return response.json() as Promise<TournamentPlayers>;
            }),
        ]);
        return {...base, scheduleDraft, players};
    });
    const draw = recentRead(() => requestDraw<DrawManagementResponse>(
        `${siteConfig.backend_url}/api/tournament-draw/${encodeURIComponent(name)}`,
    ));
    return {round: common, scheduler, draw};
}

let active: {user: Me; name: string; reads: ReturnType<typeof makeWorkspace>} | undefined;

export function scheduleWorkspace(user: Me, name: string) {
    if (!active || active.user !== user || active.name !== name) {
        active = {user, name, reads: makeWorkspace(user, name)};
    }
    return active.reads;
}

export function invalidateScheduleWorkspace(name: string) {
    if (active?.name === name) active = undefined;
}
