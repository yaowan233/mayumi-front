"use client";

import Link from "next/link";
import {useTranslations} from "@/components/language";
import {tournamentManagementPath} from "@/lib/tournament_routes";

const sections = [
    {path: "scheduler", label: "比赛安排"},
    {path: "round", label: "轮次设置"},
    {path: "draw", label: "淘汰赛对阵"},
] as const;

export function ScheduleManagementNav({tournament, current, canEditRounds, dirty, busy}: {
    tournament: string;
    current: typeof sections[number]["path"];
    canEditRounds: boolean;
    dirty?: boolean;
    busy?: boolean;
}) {
    const t = useTranslations();
    return <nav aria-label={t("赛程管理")} className="flex flex-wrap gap-1 border-b border-default-200 pb-2">
        {sections.filter(section => section.path !== "round" || canEditRounds || current === "round").map(section =>
            <Link key={section.path} href={`${tournamentManagementPath(tournament)}/${section.path}`}
                aria-current={current === section.path ? "page" : undefined}
                className="rounded-lg px-3 py-2 text-sm font-semibold text-default-600 hover:bg-default-100 aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary"
                onNavigate={event => {
                    if (busy || current === section.path || (dirty && !window.confirm(t("有未保存的更改，仍要切换吗？")))) event.preventDefault();
                }}>
                {t(section.label)}
            </Link>)}
    </nav>;
}
