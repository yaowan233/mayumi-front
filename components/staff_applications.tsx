"use client";

import {useRef, useState} from "react";
import {Avatar, Button, EmptyState, Input, ListBox, Select, Skeleton} from "@heroui/react";
import {useTranslations} from "@/components/language";
import {formatUtcDateTime} from "@/lib/datetime";
import type {RegistrationInfo} from "@/components/homepage";

export type StaffApplication = RegistrationInfo & {name?: string | null; avatar_url?: string | null; revision?: string; availableRoles?: string[]};
export type ReviewedStaffApplication = {
    revision: string; uid: number; name: string | null; qqNumber: string; acceptedRoles: string[]; reviewedAt: string;
};
type CompleteApplication = (application: StaffApplication, positions?: string[]) => Promise<void>;

const positionLabels: Record<string, string> = {
    referee: "裁判", streamer: "直播", commentator: "解说", mappooler: "选图", custom_mapper: "作图",
    graphic_designer: "设计", scheduler: "赛程安排", 时间安排: "赛程安排", map_tester: "测图", donator: "赞助",
};

function ApplicationRow({application, roles, onComplete}: {application: StaffApplication; roles: string[]; onComplete: CompleteApplication}) {
    const t = useTranslations();
    const [pending, setPending] = useState(false);
    const [error, setError] = useState("");
    const detailsRef = useRef<HTMLDetailsElement>(null);
    const roleOptions = application.availableRoles ?? [];
    const [selected, setSelected] = useState(roleOptions);
    const {uid, name, isFirstTimeStaff} = application;
    const disabled = !application.revision || !uid || pending;
    async function submit(positions?: string[]) {
        setPending(true);
        setError("");
        try {await onComplete(application, positions);}
        catch (cause) {setError(cause instanceof Error ? cause.message : "处理失败，请重试");}
        finally {setPending(false);}
    }
    const details = [
        ["QQ", application.qqNumber], ["赛事经历", application.tournamentExperience],
        ["其他说明", application.otherDetails], ["补充备注", application.additionalComments],
    ].filter(([, value]) => value?.trim());

    return (
        <article className="relative border-b border-default-200 last:border-0 dark:border-white/10">
            <details ref={detailsRef} className="group">
                <summary className="grid cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-3 pl-3 pr-28 hover:bg-default-100/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:grid-cols-[auto_minmax(6rem,1fr)_minmax(0,1fr)_auto_auto] sm:pl-4 [&::-webkit-details-marker]:hidden">
                    <Avatar className="size-9 shrink-0 rounded-xl">
                        <Avatar.Image src={application.avatar_url || (uid ? `https://a.ppy.sh/${uid}` : undefined)} alt=""/>
                        <Avatar.Fallback>{name?.slice(0, 2) || "?"}</Avatar.Fallback>
                    </Avatar>
                    <span className="min-w-0">
                        <span className="block break-words text-sm font-bold text-foreground">{name || t("用户名暂不可用")}</span>
                        {uid && <span className="block text-xs tabular-nums text-default-500">osu! ID {uid}</span>}
                    </span>
                    <span className="col-span-2 col-start-2 row-start-2 flex flex-wrap gap-1 sm:col-span-1 sm:col-start-auto sm:row-start-auto">
                        {roles.map(role => <span key={role} className="rounded-md bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">{t(role)}</span>)}
                    </span>
                    <span className="col-span-2 col-start-2 row-start-3 text-xs text-default-500 sm:col-span-1 sm:col-start-auto sm:row-start-auto">
                        {isFirstTimeStaff == null ? t("经历未填写") : isFirstTimeStaff ? t("首次担任 Staff") : t("有 Staff 经历")}
                    </span>
                    <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" className="col-start-3 row-start-1 size-4 text-default-500 transition-transform group-open:rotate-180 sm:col-start-auto sm:row-start-auto">
                        <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                </summary>
                <div className="space-y-3 border-t border-default-200 bg-default-100/40 px-4 py-4 text-sm sm:px-6 dark:border-white/10">
                    {details.length > 0 && <dl className="space-y-3">{details.map(([label, value]) => (
                        <div key={label} className="grid gap-1 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-4">
                            <dt className="font-medium text-default-500">{t(label)}</dt>
                            <dd className="whitespace-pre-wrap break-words leading-relaxed">{value}</dd>
                        </div>
                    ))}</dl>}
                    {uid && <a href={`https://osu.ppy.sh/users/${uid}`} target="_blank" rel="noreferrer" className="inline-flex text-xs font-semibold text-primary hover:underline">{t("查看 osu! 资料")} ↗</a>}
                    {roleOptions.length > 1 && <fieldset className="flex flex-wrap items-center gap-3" disabled={pending}>
                        <legend className="mb-2 font-semibold">{t("录用职位")}</legend>
                        {roleOptions.map(role => <label key={role} className="flex cursor-pointer items-center gap-1.5">
                            <input type="checkbox" className="accent-primary" checked={selected.includes(role)}
                                onChange={event => setSelected(current => event.target.checked ? [...current, role] : current.filter(value => value !== role))}/>
                            {t(positionLabels[role])}
                        </label>)}
                        <Button size="sm" variant="primary" isDisabled={disabled || !selected.length}
                            onPress={() => submit(selected)}>{t("加入成员")}</Button>
                    </fieldset>}
                    {roleOptions.length > 0 && <Button size="sm" variant="ghost" isDisabled={disabled}
                        onPress={() => submit()}>{t("仅标记处理完成")}</Button>}
                </div>
            </details>
            <Button size="sm" variant={roleOptions.length ? "primary" : "secondary"} isPending={pending} isDisabled={disabled}
                className="absolute right-2 top-3"
                onPress={() => {
                    if (roleOptions.length > 1 && detailsRef.current) {
                        detailsRef.current.open = true;
                        detailsRef.current.querySelector<HTMLInputElement>("input")?.focus();
                    } else {
                        void submit(roleOptions.length ? roleOptions : undefined);
                    }
                }}>{roleOptions.length > 1 ? t("选择职位") : roleOptions.length ? t("加入成员") : t("处理完成")}</Button>
            {error && <p role="alert" className="px-4 pb-3 text-sm text-danger">{t(error)}</p>}
        </article>
    );
}

export function StaffApplications({applications, onComplete}: {applications: StaffApplication[]; onComplete: CompleteApplication}) {
    const t = useTranslations();
    const [query, setQuery] = useState("");
    const [role, setRole] = useState("");
    if (!applications.length) return <EmptyState>{t("暂无 Staff 申请")}</EmptyState>;

    const rows = applications.map(application => ({
        application,
        roles: [...new Set((application.selectedPositions ?? []).map(position => positionLabels[position] ?? position))],
    }));
    const roles = [...new Set(rows.flatMap(row => row.roles))];
    const selectedRole = roles.includes(role) ? role : "";
    const term = query.trim().toLowerCase();
    const matches = rows.filter(({application, roles}) =>
        (!selectedRole || roles.includes(selectedRole)) && [application.name, application.uid, application.qqNumber]
            .some(value => String(value ?? "").toLowerCase().includes(term))
    );

    return (
        <div className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row">
                <Input type="search" aria-label={t("搜索申请人、osu! ID 或 QQ")} placeholder={t("搜索申请人、osu! ID 或 QQ")}
                    value={query} onChange={event => setQuery(event.target.value)} variant="secondary" className="w-full min-w-0 sm:flex-1"/>
                <Select aria-label={t("意向职位")} value={selectedRole || "all"} onChange={key => setRole(key === "all" ? "" : String(key ?? ""))} variant="secondary" className="sm:w-44">
                    <Select.Trigger><Select.Value/><Select.Indicator/></Select.Trigger>
                    <Select.Popover><ListBox>
                        <ListBox.Item id="all" textValue={t("全部职位")}>{t("全部职位")}</ListBox.Item>
                        {roles.map(position => <ListBox.Item key={position} id={position} textValue={t(position)}>{t(position)}</ListBox.Item>)}
                    </ListBox></Select.Popover>
                </Select>
            </div>
            <p aria-live="polite" className="text-xs tabular-nums text-default-500">
                {term || selectedRole ? t("显示 {0} / {1} 份申请", matches.length, rows.length) : t("共 {0} 份申请", rows.length)}
            </p>
            {matches.length ? <div className="overflow-hidden rounded-xl border border-default-200 bg-surface dark:border-white/10">
                {matches.map(({application, roles}) => <ApplicationRow key={application.revision ?? application.uid ?? application.qqNumber} application={application} roles={roles} onComplete={onComplete}/>)}
            </div> : <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-default-200 px-4 py-8 text-sm text-default-500">
                {t("没有符合条件的申请")}
                <Button variant="secondary" size="sm" onPress={() => {setQuery(""); setRole("");}}>{t("清除筛选")}</Button>
            </div>}
        </div>
    );
}

export function StaffApplicationHistory({records}: {records: ReviewedStaffApplication[]}) {
    const t = useTranslations();
    if (!records.length) return <EmptyState>{t("暂无历史申请")}</EmptyState>;
    return <ul className="divide-y divide-default-200">
        {records.map(record => <li key={record.revision} className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm">
            <div>
                <p className="font-semibold">{record.name || t("用户名暂不可用")}</p>
                <p className="text-xs text-default-500">osu! ID {record.uid}</p>
                <p className="mt-1 select-text tabular-nums">QQ · {record.qqNumber || t("未填写")}</p>
            </div>
            <div className="text-end">
                <p>{record.acceptedRoles.length
                    ? record.acceptedRoles.map(role => t(positionLabels[role] ?? role)).join(", ")
                    : t("已处理")}</p>
                <p className="text-xs text-default-500">{formatUtcDateTime(record.reviewedAt)}</p>
            </div>
        </li>)}
    </ul>;
}

export function StaffApplicationsSkeleton() {
    const t = useTranslations();
    return <div role="status" aria-busy="true"><span className="sr-only">{t("正在加载 Staff 申请")}</span>
        <div aria-hidden="true" className="space-y-3">
            <Skeleton className="h-9 w-full rounded-lg"/>
            {[0, 1, 2].map(i => <div key={i} className="flex items-center gap-3 px-3 py-2">
                <Skeleton className="size-9 shrink-0 rounded-xl"/><Skeleton className="h-4 w-1/3"/><Skeleton className="ml-auto h-4 w-1/4"/>
            </div>)}
        </div>
    </div>;
}
