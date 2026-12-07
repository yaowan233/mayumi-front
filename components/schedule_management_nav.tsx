"use client";

import Link, {useLinkStatus} from "next/link";
import {useContext, useEffect} from "react";
import CurrentUserContext from "@/app/user_context";
import {scheduleWorkspace, type ScheduleTab} from "@/lib/schedule_workspace";
import {useTranslations} from "@/components/language";
import {tournamentManagementPath} from "@/lib/tournament_routes";

const sections = [
    {path: "scheduler", label: "比赛安排"},
    {path: "round", label: "轮次设置"},
    {path: "draw", label: "淘汰赛对阵"},
] as const;

function TabLabel({children}: {children: string}) {
    const {pending} = useLinkStatus();
    return <span aria-busy={pending} className={pending ? "text-primary underline underline-offset-4" : undefined}>{children}</span>;
}

export function ScheduleManagementNav({tournament, current, canEditRounds, dirty, busy}: {
    tournament: string;
    current: typeof sections[number]["path"];
    canEditRounds: boolean;
    dirty?: boolean;
    busy?: boolean;
}) {
    const t = useTranslations();
    const user = useContext(CurrentUserContext)?.currentUser;
    useEffect(() => {
        if (!user || busy || dirty) return;
        const connection = (navigator as Navigator & {connection?: {saveData?: boolean; effectiveType?: string}}).connection;
        if (connection?.saveData || connection?.effectiveType?.includes("2g")) return;
        const timer = window.setTimeout(() => {
            const reads = scheduleWorkspace(user, tournament);
            for (const {path} of sections) {
                if (path !== current && (path !== "round" || canEditRounds)) {
                    void reads[path]().catch(() => {});
                }
            }
        }, 350);
        return () => window.clearTimeout(timer);
    }, [user, tournament, current, canEditRounds, busy, dirty]);
    const prepare = (tab: ScheduleTab) => {
        if (user && tab !== current && !busy && !dirty) {
            void scheduleWorkspace(user, tournament)[tab]().catch(() => {});
        }
    };
    return <nav aria-label={t("赛程管理")} className="flex flex-wrap gap-1 border-b border-default-200 pb-2">
        {sections.filter(section => section.path !== "round" || canEditRounds || current === "round").map(section =>
            <Link key={section.path} href={`${tournamentManagementPath(tournament)}/${section.path}`}
                prefetch={true} onPointerEnter={() => prepare(section.path)}
                onFocus={() => prepare(section.path)} onPointerDown={() => prepare(section.path)}
                aria-current={current === section.path ? "page" : undefined}
                className="rounded-lg px-3 py-2 text-sm font-semibold text-default-600 hover:bg-default-100 aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary"
                onNavigate={event => {
                    if (busy || current === section.path || (dirty && !window.confirm(t("有未保存的更改，仍要切换吗？")))) event.preventDefault();
                }}>
                <TabLabel>{t(section.label)}</TabLabel>
            </Link>)}
    </nav>;
}
