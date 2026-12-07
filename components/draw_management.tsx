"use client";
import {tournamentPath, tournamentManagementPath} from "@/lib/tournament_routes";
import {useLocale, useTranslations} from "@/components/language";

import {invalidateScheduleWorkspace, scheduleWorkspace} from "@/lib/schedule_workspace";
import {FieldHelp} from "@/components/field_help";
import {ScheduleManagementNav} from "@/components/schedule_management_nav";
import {DrawManagementSkeleton} from "@/components/page_skeleton";
import {useContext, useState} from "react";
import useSWR from "swr";
import NextLink from "next/link";
import {useRouter} from "next/navigation";
import {Button, Input, Label, Modal, TextField} from "@heroui/react";
import CurrentUserContext from "@/app/user_context";
import {siteConfig} from "@/config/site";
import {formatLocalDateTime, localDateTimeInputToUtc, utcDateTimeToLocalInput} from "@/lib/datetime";
import {DRAW_STATUS, DrawRequestError, drawStageChoices, newScheduleStages, type ScheduleRound, drawSlotLabel, requestDraw, visibleDraw, type DrawManagementResponse, type DrawResponse, type DrawMatch, type DrawRound, type TournamentDraw} from "@/lib/tournament_draw";
import {TournamentDrawBoard} from "@/components/tournament_draw";
import {getDraftSection} from "@/lib/tournament_drafts";
import {isScheduleVisible} from "@/lib/schedule_possibilities";


type SchedulePreview = {
    supports_stage_assignments?: boolean;
    revision: number;
    matches: {id: string; stage_name: string; team1: string; team2: string; datetime: string | null; exists: boolean; moved?: boolean; removed?: boolean; conditional?: boolean; is_future_pending?: boolean; possible_pairings?: {team1: string; team2: string; match_time?: string | null}[]}[];
};

export function DrawManagement({tournamentName}: {tournamentName: string}) {
    const t = useTranslations();
    const session = useContext(CurrentUserContext);
    const user = session?.currentUser;
    const url = `${siteConfig.backend_url}/api/tournament-draw/${encodeURIComponent(tournamentName)}`;
    const {data, error, mutate} = useSWR(user?.uid ? [url, user.uid] : null, () => scheduleWorkspace(user!, tournamentName).draw(), {refreshInterval: 15000});
    if (session?.isLoading) return <DrawManagementSkeleton/>;
    if (user === null) return <p>{t("请先登录。")}</p>;
    if (error) return <div className="flex items-center gap-3"><p role="alert">{t.feedback(error.message)}</p><Button variant="secondary" onPress={() => void mutate()}>{t("重试")}</Button></div>;
    if (!data) return <DrawManagementSkeleton/>;
    return <DrawEditor key={`${tournamentName}:${user?.uid}`} data={data} url={url} tournamentName={tournamentName} onChange={async response => {invalidateScheduleWorkspace(tournamentName); await mutate({...data, ...response}, {revalidate: false});}} onReload={async () => {invalidateScheduleWorkspace(tournamentName); await mutate();}}/>;
}

function DrawEditor({data, url, tournamentName, onChange, onReload}: {
    data: DrawManagementResponse; url: string; tournamentName: string;
    onChange: (response: DrawResponse) => Promise<void>; onReload: () => Promise<void>;
}) {
    const t = useTranslations();
    const locale = useLocale();
    const router = useRouter();
    const [order, setOrder] = useState(data.entrants.map(p => p.id));
    const [excluded, setExcluded] = useState<string[]>(data.saved_schedule?.entrant_ids?.length ? data.entrants.filter(p => !data.saved_schedule!.entrant_ids!.includes(p.id)).map(p => p.id) : []);
    const [format, setFormat] = useState<"single" | "double">("double");
    const [mode, setMode] = useState<"seed" | "ongoing" | "completed">((data.saved_schedule?.match_count ?? 0) > 0 ? "ongoing" : "seed");
    const [pending, setPending] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [selectedId, setSelectedId] = useState<string>();
    const [confirmation, setConfirmation] = useState<{path: string; body: Record<string, unknown>; message: string} | null>(null);
    const [schedulePreview, setSchedulePreview] = useState<(SchedulePreview & {newStages: string[]; hasConfiguredStages: boolean; assignments: Record<string, string>}) | null>(null);
    const [stageEdits, setStageEdits] = useState<Record<string, string>>({});
    const hasStageEdits = Object.values(stageEdits).some(Boolean);
    const [allowNewStages, setAllowNewStages] = useState(false);
    const {data: configured, mutate: updateConfigured} = useSWR(
        [url, "rounds"], () => getDraftSection<ScheduleRound[]>(tournamentName, "rounds"),
    );
    const needsStageConfirmation = Boolean(schedulePreview?.hasConfiguredStages && schedulePreview.newStages.length);
    const available = data.entrants.map(p => p.id);
    const ordered = [...order.filter(id => available.includes(id)), ...available.filter(id => !order.includes(id))];
    const selected = ordered.filter(id => !excluded.includes(id));
    const match = data.state?.matches.find(m => m.id === selectedId);
    const hasSavedSchedule = (data.saved_schedule?.match_count ?? 0) > 0;
    const visibleRounds = data.state ? visibleDraw(data.state).rounds : [];
    const stages = data.state ? drawStageChoices(configured?.data ?? [], data.state.rounds) : [];

    const execute = async (path: string, body: Record<string, unknown>, method = "POST") => {
        setPending(true); setError(""); setMessage(""); setConfirmation(null);
        try {
            const response = await requestDraw<DrawResponse>(`${url}/${path}`, {...body, revision: data.revision}, method);
            await onChange(response);
            setMessage(path.endsWith("/stage") ? "所属阶段已保存。生成赛程草稿时，这一轮比赛会归入所选阶段，已有比赛的时间和人员会保留。" : path === "publish" ? "对阵图已发布，公开赛程页会自动更新。" : "草稿已保存，晋级关系已更新。发布后观众即可看到。" );
            setSchedulePreview(null);
            return response;
        } catch (e) {
            if (e instanceof DrawRequestError && e.dependentMatches.length) setConfirmation({path, body, message: `${e.message}（${e.dependentMatches.join("、")}）`});
            else setError(e instanceof Error ? e.message : "操作失败，请重试");
        } finally {setPending(false);}
    };

    const previewSchedule = async (revision: number, assignments: Record<string, string> = {}) => {
        setPending(true); setError("");
        try {
            const [preview, rounds] = await Promise.all([
                requestDraw<SchedulePreview>(`${url}/schedule-preview`, {revision, stage_assignments: assignments}),
                getDraftSection<ScheduleRound[]>(tournamentName, "rounds"),
            ]);
            if (Object.keys(assignments).length && !preview.supports_stage_assignments) throw new Error("请重新打开赛程预览");
            setStageEdits({});
            await updateConfigured(rounds, {revalidate: false});
            setAllowNewStages(false);
            setSchedulePreview({...preview, assignments, newStages: newScheduleStages(rounds.data, preview.matches),
                hasConfiguredStages: rounds.data.some(round => !round.is_lobby)});
        } catch (e) {
            setError(e instanceof Error ? e.message : "预览生成失败，请重试");
        } finally {setPending(false);}
    };

    const generateDraw = async (withSchedule: boolean) => {
        if (data.state && !window.confirm(t("重新生成会替换当前对阵草稿中的修改。原赛程不受影响，已发布对阵图在再次发布前不会改变。确认生成？"))) return;
        setSelectedId(undefined);
        const response = await execute(mode === "seed" ? "generate" : "from-schedule", mode === "completed"
            ? {mode} : {mode, entrants: selected, format, reset_final: true});
        if (response && withSchedule) await previewSchedule(response.revision);
    };
    const generationDisabled = pending || (mode !== "completed" && (selected.length < 2 || selected.length > 128));

    const saveSchedule = async () => {
        if (!schedulePreview || schedulePreview.revision !== data.revision) return;
        if (hasStageEdits) {
            const assignments = {...schedulePreview.assignments};
            for (const [stage, target] of Object.entries(stageEdits)) if (target) assignments[stage] = target;
            await previewSchedule(schedulePreview.revision, assignments);
            return;
        }
        if (needsStageConfirmation && !allowNewStages) return;
        setPending(true); setError("");
        try {
            const response = await requestDraw<DrawResponse>(`${url}/to-schedule`, {revision: schedulePreview.revision, stage_assignments: schedulePreview.assignments});
            await onChange(response);
            setSchedulePreview(null);
            router.push(`${tournamentManagementPath(tournamentName)}/scheduler`);
        } catch (e) {
            setError(e instanceof Error ? e.message : "操作失败，请重试");
        } finally {setPending(false);}
    };

    const move = (id: string, delta: number) => {
        const next = [...ordered], from = next.indexOf(id), to = from + delta;
        if (to >= 0 && to < next.length) {[next[from], next[to]] = [next[to], next[from]]; setOrder(next);}
    };

    return <div className="flex flex-col gap-6">
        <ScheduleManagementNav tournament={tournamentName} current="draw" canEditRounds={data.can_publish} busy={pending}/>
        <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-default-500">{data.state ? data.has_changes ? t("有未发布的对阵更改") : t("对阵图已发布") : hasSavedSchedule ? t("可直接使用已保存的赛事信息生成对阵图。") : t("选择参赛名单和赛制，生成对阵草稿。")}</p>
            <div className="flex flex-wrap items-center gap-2">
                <NextLink href={`${tournamentPath(tournamentName)}/schedule?view=bracket`} className="mr-2 text-sm text-primary">{t("查看公开对阵图")}</NextLink>
                <Button variant="secondary" isDisabled={pending} onPress={() => {setConfirmation(null); void onReload().catch(() => setError("重新加载失败，请重试"));}}>{t("重新加载")}</Button>
                {data.state && <Button variant="secondary" isDisabled={pending} onPress={() => void previewSchedule(data.revision)}>{t("生成赛程草稿")}</Button>}
                {data.can_publish && <div className="flex items-center gap-1">
                    <Button variant="primary" isDisabled={pending || !data.state || !data.has_changes} onPress={() => void execute("publish", {})}>{t("发布对阵图")}</Button>
                    <FieldHelp label={t("对阵图发布说明")}>{t("发布后，观众可以查看对阵图和晋级关系。改过比赛时间或裁判后，还需在「比赛安排」发布赛程。")}</FieldHelp>
                </div>}
            </div>
        </div>
        {message && <p role="status" className="text-sm text-default-600">{t.feedback(message)}</p>}
        {error && !schedulePreview && <p role="alert" className="text-sm text-danger">{t.feedback(error)}</p>}
        <Modal isOpen={schedulePreview !== null} onOpenChange={open => {if (!open && !pending) setSchedulePreview(null);}}>
            <Modal.Backdrop><Modal.Container size="lg"><Modal.Dialog>
                <Modal.CloseTrigger isDisabled={pending}/>
                <Modal.Header><Modal.Heading>{t("确认生成赛程草稿")}</Modal.Heading></Modal.Header>
                <Modal.Body className="flex flex-col gap-4">
                    <p className="text-sm text-default-600">{t("前置轮次全部结束后，才显示下一轮比赛。同一轮内只显示已确定比赛和直接下一场的候选，可分别安排时间。赛果确定后只保留实际对阵，并沿用对应时间。已生成的必然轮空会在确认后从草稿中移除。")}</p>
                    <p className="rounded-xl bg-warning/10 p-3 text-sm">{t("比赛时间需要你确认：已有时间会保留，未设置时间的比赛保持“时间待定”。请到赛程管理确认时间和人员后再发布，待定对手会随赛果自动更新。")}</p>
                    {schedulePreview && schedulePreview.newStages.length > 0 && <div className="rounded-xl border border-warning/40 p-3 text-sm">
                        <div className="flex items-center gap-1">
                            <p className="font-semibold">{t("将新增赛程阶段：{0}", schedulePreview.newStages.join("、"))}</p>
                            {needsStageConfirmation && schedulePreview.supports_stage_assignments && <FieldHelp label={t("轮次归属说明")}>
                                {t("选已有轮次会把比赛排入该轮，例如把「第 1 轮」排入「半决赛」。选「保留为新轮次」会在保存草稿时另外创建一轮。")}
                            </FieldHelp>}
                        </div>
                        {needsStageConfirmation && <>
                            {schedulePreview.supports_stage_assignments ? <div className="my-3 grid gap-2">
                                {schedulePreview.newStages.map(stage => <label key={stage} className="flex flex-wrap items-center gap-2">
                                    <span className="font-medium">{stage}</span>
                                    <select aria-label={t("{0} 对应的赛事轮次", stage)} value={stageEdits[stage] || ""} disabled={pending}
                                        onChange={event => setStageEdits({...stageEdits, [stage]: event.target.value})}
                                        className="rounded-lg border border-default-200 bg-surface px-2 py-1.5">
                                        <option value="">{t("保留为新轮次")}</option>
                                        {configured?.data.filter(round => !round.is_lobby).map(round => <option key={round.stage_name} value={round.stage_name}>{round.stage_name}</option>)}
                                    </select>
                                </label>)}
                            </div> : <button type="button" className="my-2 block font-semibold text-primary" onClick={() => {
                                setSchedulePreview(null);
                                requestAnimationFrame(() => {
                                    const section = document.querySelector<HTMLDetailsElement>("#round-stages");
                                    if (section) { section.open = true; section.scrollIntoView({block: "start"}); section.querySelector("summary")?.focus({preventScroll: true}); }
                                });
                            }}>{t("调整所属阶段")}</button>}
                            {!hasStageEdits && <label className="flex items-center gap-2"><input type="checkbox" disabled={pending} checked={allowNewStages} onChange={e => setAllowNewStages(e.target.checked)}/>{t("另行创建以上阶段")}</label>}
                        </>}
                    </div>}
                    {schedulePreview && <>
                        <p className="text-sm">{t("新增")} {schedulePreview.matches.filter(m => isScheduleVisible(m) && !m.exists && !m.removed).length} {t("场 · 保留")} {schedulePreview.matches.filter(m => isScheduleVisible(m) && m.exists && !m.removed).length} {t("场 · 调整阶段")} {schedulePreview.matches.filter(m => isScheduleVisible(m) && m.moved).length} {t("场 · 清理轮空")} {schedulePreview.matches.filter(m => m.removed).length} {t("场")}</p>
                        <div className="max-h-80 overflow-auto rounded-xl border border-default-200">
                            <table className="w-full text-left text-sm"><thead><tr className="bg-default-100"><th className="p-3">{t("轮次 / 对阵")}</th><th className="p-3">{t("比赛时间")}</th></tr></thead><tbody>
                                {schedulePreview.matches.filter(isScheduleVisible).flatMap(item => (item.possible_pairings?.length ? item.possible_pairings : [{team1: item.team1, team2: item.team2}]).map((pair, index) => <tr key={`${item.id}:${index}`} className="border-t border-default-200"><td className="p-3"><span className="text-xs text-default-500">{item.stage_name} · {item.id} · {item.removed ? t("移除轮空 / 无需进行") : item.moved ? t("移入此阶段") : item.exists ? t("已存在") : t("新增")}{item.possible_pairings?.length ? t(" · 可能对阵") : ""}</span><p>{pair.team1} {t("对")} {pair.team2}</p>{item.conditional && <p className="text-xs text-warning">{t("条件比赛：败者组冠军赢得首场总决赛后进行")}</p>}</td><td className="p-3">{formatLocalDateTime(pair.match_time !== undefined ? pair.match_time : item.datetime, undefined, locale) || t("时间待定")}</td></tr>))}
                            </tbody></table>
                        </div>
                        {schedulePreview.revision !== data.revision && <p role="alert" className="text-sm text-danger">{t("对阵图已更新，请关闭并重新生成预览。")}</p>}
                        {error && <p role="alert" className="text-sm text-danger">{t.feedback(error)}</p>}
                    </>}
                </Modal.Body>
                <Modal.Footer><Button variant="ghost" isDisabled={pending} onPress={() => setSchedulePreview(null)}>{t("取消")}</Button><Button variant="primary" isDisabled={pending || !schedulePreview?.matches.length || schedulePreview.revision !== data.revision || (!hasStageEdits && needsStageConfirmation && !allowNewStages)} isPending={pending} onPress={() => void saveSchedule()}>{hasStageEdits ? t("按所选轮次预览") : t("保存草稿并进入赛程管理")}</Button></Modal.Footer>
            </Modal.Dialog></Modal.Container></Modal.Backdrop>
        </Modal>
        {data.state?.warnings?.length ? <details className="rounded-xl border border-warning/30 p-4"><summary className="cursor-pointer text-sm font-medium">{t("导入提示（")}{data.state.warnings.length}）</summary><ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-default-500">{data.state.warnings.map((warning, i) => <li key={i}>{t.feedback(warning)}</li>)}</ul></details> : null}
        {confirmation && <div role="alert" className="rounded-xl border border-warning/40 bg-warning/10 p-4">
            <p>{t(confirmation.message)}</p><div className="mt-3 flex gap-2"><Button variant="danger" isDisabled={pending} onPress={() => void execute(confirmation.path, {...confirmation.body, reset_dependents: true}, "PUT")}>{t("确认修改并清除后续比分")}</Button><Button variant="secondary" onPress={() => setConfirmation(null)}>{t("取消")}</Button></div>
        </div>}
        <details open={!data.state} className="rounded-2xl border border-default-200 dark:border-white/10">
            <summary className="cursor-pointer p-5 font-bold">{t("生成对阵图")}</summary>
            <div className="flex flex-col gap-5 px-5 pb-5">
                <label className="flex flex-col gap-2 text-sm font-medium">{t("生成方式")}<select value={mode} disabled={pending} onChange={e => setMode(e.target.value as typeof mode)} className="h-10 self-start rounded-xl border border-default-200 bg-surface px-3"><option value="seed">{t("新建完整赛程")}</option>{hasSavedSchedule && <><option value="ongoing">{t("补全未完赛赛程")}</option><option value="completed">{t("导入已完赛赛事")}</option></>}</select></label>
                <p className="text-sm text-default-500">{mode === "completed" ? t("读取已保存赛程，按历史比分推算未配置的 BO，恢复赛果与晋级线。") : mode === "ongoing" ? t("保留已有对阵、比分和时间，补齐未来赛程。请确认下方包含所有淘汰赛选手；BO 可留空待定。") : t("提前生成完整单败或双败赛程，未来席位显示对应比赛的胜者或败者，BO 可留空待定。")}</p>
                {mode !== "completed" && <>
                <div className="flex flex-wrap items-end gap-4">
                    <div className="flex flex-col gap-2 text-sm font-medium">
                        <div className="flex items-center gap-1">
                            <label htmlFor="draw-format">{t("赛制")}</label>
                            <FieldHelp label={t("赛制说明")}>{t("单败中输一场即淘汰。双败中，胜者组输一场会进入败者组。若败者组冠军赢下首场总决赛，双方再打一场决胜。")}</FieldHelp>
                        </div>
                        <select id="draw-format" value={format} disabled={pending} onChange={e => setFormat(e.target.value as "single" | "double")} className="h-10 rounded-xl border border-default-200 bg-surface px-3">
                            <option value="double">{t("双败淘汰（总决赛可重置）")}</option>
                            <option value="single">{t("单败淘汰")}</option>
                        </select>
                    </div>
                    <Button variant="secondary" isDisabled={pending} onPress={() => {const shuffled = [...ordered]; for (let i = shuffled.length - 1; i > 0; i--) {const j = Math.floor(Math.random() * (i + 1)); [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];} setOrder(shuffled);}}>{t("随机排种子")}</Button>
                </div>
                <p className="text-sm text-default-500">{t("已选择")} {selected.length} {t("个参赛单位。")}{mode === "ongoing" ? t("已有对阵优先，其余席位按列表顺序安排。") : t("列表顺序即种子顺序，可上下调整；人数不足时高种子优先轮空。")}{t("各轮 BO 可在「轮次设置」中修改。")}</p>
                <div className="grid max-h-80 gap-2 overflow-auto md:grid-cols-2">
                    {ordered.map((id, index) => {const entrant = data.entrants.find(p => p.id === id)!; return <div key={id} className="flex items-center gap-2 rounded-xl border border-default-200 p-2 dark:border-white/10">
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3"><input type="checkbox" disabled={pending} checked={!excluded.includes(id)} onChange={e => setExcluded(e.target.checked ? excluded.filter(value => value !== id) : [...excluded, id])} className="size-4 accent-primary"/><span className="w-6 text-center text-xs text-default-500">{selected.includes(id) ? selected.indexOf(id) + 1 : "—"}</span><span className="truncate text-sm" title={entrant.name}>{entrant.name}</span></label>
                        <Button size="sm" variant="secondary" aria-label={t("{0} 种子上移", entrant.name)} isDisabled={pending || index === 0} onPress={() => move(id, -1)}>↑</Button><Button size="sm" variant="secondary" aria-label={t("{0} 种子下移", entrant.name)} isDisabled={pending || index === ordered.length - 1} onPress={() => move(id, 1)}>↓</Button>
                    </div>;})}
                    {!ordered.length && <p className="text-default-500">{t("暂无已报名选手或已审核队伍。")}</p>}
                </div>
                </>}
                <div className="flex flex-wrap gap-2">
                    {mode !== "completed" && <Button variant="primary" isDisabled={generationDisabled} onPress={() => void generateDraw(true)}>{t("生成对阵并预览赛程")}</Button>}
                    <Button variant={mode === "completed" ? "primary" : "secondary"} isDisabled={generationDisabled} onPress={() => void generateDraw(false)}>{mode === "completed" ? t("导入已完赛赛程") : t("仅生成对阵")}</Button>
                </div>
            </div>
        </details>
        {data.state && <>
            <details id="round-stages" className="scroll-mt-24 rounded-2xl border border-default-200 dark:border-white/10">
                <summary className="cursor-pointer p-5 font-bold">{t("每轮所属阶段")}</summary>
                <p className="px-5 pb-4 text-sm text-default-500">{t("胜败者组可分别选择阶段，例如把败者组第 1 轮安排在 RO16。同一阶段共用 BO；轮空列已隐藏。保存后点击「生成赛程草稿」核对并确认。")}</p>
                <div className="grid gap-3 px-5 pb-5 lg:grid-cols-2">
                    {visibleRounds.map(round => <RoundStageEditor key={`${round.id}:${data.revision}`} round={round} number={visibleRounds.filter(item => item.bracket === round.bracket).findIndex(item => item.id === round.id) + 1} stages={stages} pending={pending} onSave={stage_name => void execute(`rounds/${round.id}/stage`, {stage_name}, "PUT")}/>)}
                </div>
            </details>
            <TournamentDrawBoard state={data.state} selectedId={selectedId} onSelect={item => {setSelectedId(item.id); setConfirmation(null);}}/>
            {match && <MatchEditor key={`${match.id}:${data.revision}`} match={match} state={data.state} pending={pending} onSave={body => void execute(`matches/${match.id}`, body, "PUT")}/>}
        </>}
    </div>;
}

function MatchEditor({match, state, pending, onSave}: {match: DrawMatch; state: TournamentDraw; pending: boolean; onSave: (body: Record<string, unknown>) => void}) {
    const t = useTranslations();
    const [scores, setScores] = useState(match.scores.map(String));
    const [time, setTime] = useState(utcDateTimeToLocalInput(match.datetime));
    const canScore = ["ready", "playing", "completed"].includes(match.status);
    const bestOf = state.rounds.find(r => r.id === match.round_id)!.best_of;
    const validScores = scores.every(s => s.trim() && Number.isInteger(Number(s)) && Number(s) >= -1) && !scores.every(s => Number(s) === -1);
    return <div className="rounded-2xl border border-primary/30 p-5">
        <h3 className="font-bold">{match.id} · {t(DRAW_STATUS[match.status])} · {bestOf === null ? t("BO 待定") : `BO${bestOf}`}</h3>
        <p className="mt-1 text-sm text-default-500">{t("保存比分后，分数高的一方自动获胜并晋级；平分时保持未结束。弃权填 -1。BO 不影响胜负判定，比赛时间按本机时区填写。")}</p>
        <div className="mt-4 flex flex-wrap items-end gap-4">
            {[0, 1].map(index => <TextField key={index} isDisabled={pending || !canScore} value={scores[index]} onChange={value => {setScores(prev => prev.map((s, i) => i === index ? value : s));}} className="w-48"><Label className="max-w-full truncate" title={drawSlotLabel(state, match, index, t)}>{drawSlotLabel(state, match, index, t)}</Label><Input type="number" min={-1} step={1} variant="secondary"/></TextField>)}
            <TextField value={time} onChange={setTime} isDisabled={pending}><Label>{t("比赛时间（可留空）")}</Label><Input type="datetime-local" variant="secondary"/></TextField>
            <Button variant="primary" isDisabled={pending || (canScore && !validScores) || Boolean(time && !localDateTimeInputToUtc(time))} onPress={() => onSave({scores: canScore ? scores.map(Number) : null, datetime: time ? localDateTimeInputToUtc(time) : null})}>{t("保存比赛")}</Button>
        </div>
    </div>;
}

function RoundStageEditor({round, number, stages, pending, onSave}: {round: DrawRound; number: number; stages: string[]; pending: boolean; onSave: (stage: string) => void}) {
    const t = useTranslations();
    const current = round.stage_name ?? round.name;
    const [stage, setStage] = useState(current);
    return <div className="flex flex-wrap items-end gap-3 rounded-xl border border-default-200 p-3 dark:border-white/10">
        <div className="w-full"><p className="text-sm font-medium">{round.bracket === "winner" ? t("胜者组") : round.bracket === "loser" ? t("败者组") : t("总决赛")}{t("第")} {number} {t("轮 ·")} {round.id}</p><p className="text-xs text-default-500">{t("当前：")}{round.name}</p></div>
        <label className="flex flex-1 flex-col gap-2 text-sm">{t("所属阶段")}<select value={stage} disabled={pending} onChange={event => setStage(event.target.value)} className="h-10 rounded-xl border border-default-200 bg-surface px-3">{stages.map(name => <option key={name} value={name}>{name}</option>)}</select></label>
        <Button variant="secondary" isDisabled={pending || stage === current} onPress={() => onSave(stage)}>{t("保存阶段")}</Button>
    </div>;
}
