"use client";
import {tournamentNameFromParam, tournamentManagementPath} from "@/lib/tournament_routes";
import {useLocale, useTranslations} from "@/components/language";
import {ManagementSkeleton} from "@/components/page_skeleton";

import React, {type Key, useContext, useEffect, useRef, useState, useSyncExternalStore} from "react";
import {TournamentRoundInfo} from "@/app/(home)/tournament-management/[tournament]/round/page";
import CurrentUserContext from "@/app/user_context";
import {
    Accordion,
    Autocomplete,
    Avatar,
    Button,
    Card,
    Chip,
    Description,
    EmptyState,
    FieldError,
    Input,
    Label,
    ListBox,
    SearchField,
    Separator,
    Switch,
    Tabs,
    TextField,
    Tooltip,
    useFilter,
} from "@heroui/react";
import Link from "next/link";
import {siteConfig} from "@/config/site";
import {isScheduleVisible} from "@/lib/schedule_possibilities";
import {TournamentPlayers, Player, Team} from "@/app/tournaments/[tournament]/participants/page";
import {TournamentInfo} from "@/components/homepage";
import {canPublishManagedTournament, resolveManagedTournament} from "@/lib/tournament_management";
import {
    formatLocalDateTime,
    formatUtcDateTime,
    localDateTimeInputToUtc,
    toUtcISOString,
    utcDateTimeToLocalInput,
} from "@/lib/datetime";
import {getDraftSection, publishTournamentDraft, saveDraftSection} from "@/lib/tournament_drafts";
import {DraftAction, DraftSaveActions} from "@/components/draft_save_actions";
import {FieldHelp} from "@/components/field_help";
import {ScheduleManagementNav} from "@/components/schedule_management_nav";
import {ManagementBackLink} from "@/components/management_back_link";
import {getPairingTime, setPairingTime, type SchedulePairing} from "@/lib/schedule_options";
import {getMatchUrlError, normalizeMatchUrls} from "@/lib/match-links";

const subscribeToHydration = () => () => undefined;
const useHasMounted = () => useSyncExternalStore(subscribeToHydration, () => true, () => false);

// --- 图标 ---
const PlusIcon = () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <line x1="12" y1="5" x2="12" y2="19"/>
        <line x1="5" y1="12" x2="19" y2="12"/>
    </svg>);
const TrashIcon = () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <polyline points="3 6 5 6 21 6"/>
        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
    </svg>);
const ScheduleIcon = () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
        <line x1="16" y1="2" x2="16" y2="6"/>
        <line x1="8" y1="2" x2="8" y2="6"/>
        <line x1="3" y1="10" x2="21" y2="10"/>
    </svg>);

export default function SchedulerPage(props: { params: Promise<{ tournament: string }> }) {
    const t = useTranslations();
    const params = React.use(props.params);
    const tournamentName = tournamentNameFromParam(params.tournament);
    const currentUser = useContext(CurrentUserContext);

    // State
    const [roundInfo, setRoundInfo] = useState<TournamentRoundInfo[]>([]);
    const [scheduleInfo, setScheduleInfo] = useState<Schedule[]>([]);
    const [tournamentPlayers, setMembers] = useState<TournamentPlayers>({players: []});
    const [tournamentInfo, setTournamentInfo] = useState<TournamentInfo | null>(null);

    const [selectedRound, setSelectedRound] = useState<string | undefined>();
    const [isLoading, setIsLoading] = useState(true);
    const [pendingAction, setPendingAction] = useState<DraftAction | null>(null);
    const [errMsg, setErrMsg] = useState('');
    const [canPublish, setCanPublish] = useState(false);
    const [isApproved, setIsApproved] = useState(false);
    const lastSavedSchedulesRef = useRef<Schedule[]>([]);

    useEffect(() => {
        const fetchData = async () => {
            if (currentUser?.isLoading) return;
            if (currentUser?.currentUser?.uid) {
                try {
                    const [managedTournament, roundDraft, scheduleDraft, players, metaDraft] = await Promise.all([
                        resolveManagedTournament(currentUser.currentUser.uid, tournamentName),
                        getDraftSection<TournamentRoundInfo[]>(tournamentName, "rounds"),
                        getDraftSection<Schedule[]>(tournamentName, "schedule"),
                        getPlayers(tournamentName),
                        getDraftSection<TournamentInfo>(tournamentName, "meta"),
                    ]);
                    setCanPublish(canPublishManagedTournament(managedTournament, currentUser.currentUser.uid));
                    setIsApproved(managedTournament?.status === "approved");
                    const rounds = roundDraft.data;
                    setRoundInfo(rounds);
                    setScheduleInfo(scheduleDraft.data);
                    lastSavedSchedulesRef.current = scheduleDraft.data;
                    setMembers(players);
                    setTournamentInfo(metaDraft.data);
                    if (rounds.length > 0) setSelectedRound(rounds[rounds.length - 1].stage_name);
                } catch (e) {
                    setErrMsg("加载数据失败");
                } finally {
                    setIsLoading(false);
                }
            }
        };
        fetchData();
    }, [currentUser, tournamentName]);

    // 核心逻辑修改：根据比赛类型决定下拉框显示谁
    // 1. 获取所有 Staff (裁判/解说等) - 这部分始终是人
    const staffMembers = tournamentPlayers.players || [];

    // 2. 获取参赛单位 (队伍 或 个人)
    // 当前轮次是否为单人预选赛（团队赛中的特殊轮次）
    const currentRoundInfo = roundInfo.find(r => r.stage_name === selectedRound);
    const isSoloRound = currentRoundInfo?.is_solo_qualifier ?? false;
    const participantsSource = (tournamentInfo?.is_group && !isSoloRound)
        ? (tournamentPlayers.groups?.filter(group => group.is_verified) || []) // 团队赛：只显示已审核队伍
        : (tournamentPlayers.players?.filter(p => p.player) || []); // 个人赛 / 单人预选赛：显示选手

    const handleSave = async (action: DraftAction) => {
        setErrMsg('');
        const currentSchedules = scheduleInfo.filter(s => s.stage_name === selectedRound && isScheduleVisible(s));
        const isValid = currentSchedules.every(s =>
            s.is_lobby ? (s.name && s.match_time) : ((s.team1 || s.team1_placeholder) && (s.team2 || s.team2_placeholder) && (s.possible_pairings?.length ? s.possible_pairings.every(pair => getPairingTime(s, pair)) : s.match_time) && !s.is_automatic_advance)
        );

        if (action === "publish" && !isValid) {
            setErrMsg('发布前请确认当前显示比赛的时间，每种可能对阵都需要安排时间。后续轮次会在选手确定后显示。');
            return;
        }

        const shouldPublish = action === "publish";
        let draftSaved = false;
        setPendingAction(action);
        try {
            const payload = scheduleInfo.map((schedule) => ({
                ...schedule,
                match_url: normalizeMatchUrls(schedule.match_url),
                match_time: toUtcISOString(schedule.match_time) ?? schedule.match_time,
            }));
            const previousMatchUrls = getStageMatchUrls(lastSavedSchedulesRef.current, selectedRound);
            const matchUrls = getStageMatchUrls(payload, selectedRound);
            const matchUrlsChanged = JSON.stringify(previousMatchUrls) !== JSON.stringify(matchUrls);
            const saved = await saveDraftSection(tournamentName, "schedule", payload);
            draftSaved = true;
            setScheduleInfo(saved.data);
            lastSavedSchedulesRef.current = saved.data;

            let syncSummary = "";
            if (selectedRound && matchUrlsChanged && matchUrls.length > 0) {
                try {
                    const syncResult = await syncStagePlays(
                        tournamentName,
                        selectedRound,
                        matchUrls,
                    );
                    if (syncResult.matches_processed === 0) {
                        throw new Error("未识别到有效的 osu! MP 房间地址");
                    }
                    syncSummary = `已自动同步 ${syncResult.matches_processed} 个 MP 房间的统计`;
                } catch (syncError) {
                    setErrMsg(
                        `赛程草稿已保存，但统计自动同步失败：${syncError instanceof Error ? syncError.message : "网络错误"}`,
                    );
                }
            }

            if (shouldPublish) {
                const result = await publishTournamentDraft(tournamentName, {sections: ["schedule"]});
                alert(syncSummary ? `${result.message}，${syncSummary}` : result.message);
            } else {
                alert(syncSummary
                    ? t("赛程草稿已保存，{0}。公开页面尚未更新。", syncSummary)
                    : t("赛程草稿已保存，公开页面尚未更新"));
            }
        } catch (e) {
            const message = e instanceof Error ? e.message : "网络错误";
            setErrMsg(draftSaved ? `赛程草稿已保存，但发布失败：${message}` : `保存失败：${message}`);
        } finally {
            setPendingAction(null);
        }
    };

    const updateSchedule = (index: number, newSchedule: Schedule) => {
        const newInfo = [...scheduleInfo];
        newInfo[index] = newSchedule;
        setScheduleInfo(newInfo);
    };

    const removeSchedule = (index: number) => {
        const newInfo = [...scheduleInfo];
        newInfo.splice(index, 1);
        setScheduleInfo(newInfo);
    };

    const addSchedule = () => {
        if (!selectedRound) return;
        const currentRoundInfo = roundInfo.find(r => r.stage_name === selectedRound);
        const newSchedule: Schedule = {
            tournament_name: tournamentName,
            stage_name: selectedRound,
            match_id: crypto.randomUUID(),
            match_url: [""],
            is_lobby: currentRoundInfo?.is_lobby || false,
            is_winner_bracket: true,
            team1: "",
            team2: "",
            participants: [],
            referee: [],
            streamer: [],
            commentators: [],
            match_time: new Date().toISOString(),
            name: currentRoundInfo?.is_lobby ? `Lobby ${scheduleInfo.filter(s => s.stage_name === selectedRound).length + 1}` : ""
        };
        setScheduleInfo([...scheduleInfo, newSchedule]);
    };

    if (isLoading || currentUser?.isLoading) return <ManagementSkeleton page="scheduler"/>;

    return (
        <div className="w-full max-w-7xl mx-auto px-4 py-8 flex flex-col gap-8 pb-32">
            <div className="flex flex-col gap-2 border-b border-default-200 dark:border-white/5 pb-6">
                <div className="flex items-center gap-3 text-default-500 text-sm mb-1">
                    <ManagementBackLink tournament={tournamentName}/>
                    <span>/</span>
                    <span>{tournamentName}</span>
                </div>
                <h1 className="text-3xl font-black tracking-tight text-foreground flex items-center gap-3">
                    <ScheduleIcon/>
                    {t("赛程管理")}
                </h1>
                <p className="text-default-500">
                    {tournamentInfo?.is_group
                        ? isSoloRound ? t("当前轮次：单人预选赛（团队赛）") : t("当前为团队赛模式")
                        : t("当前为个人赛模式")
                    } {t("- 安排对阵表、时间及相关人员配置，可保存为草稿或直接发布。")}
                </p>

            </div>

            <ScheduleManagementNav tournament={tournamentName} current="scheduler" canEditRounds={canPublish}
                dirty={scheduleInfo !== lastSavedSchedulesRef.current} busy={pendingAction !== null}/>
            {!roundInfo.length && !errMsg && <p className="rounded-xl border border-default-200 p-4 text-sm text-default-600">
                {canPublish ? t("还没有轮次。可以在「轮次设置」添加资格赛或自定义轮次，也可以在「淘汰赛对阵」一次生成轮次和比赛。")
                    : t("还没有轮次。可以从「淘汰赛对阵」生成比赛，或请主办添加自定义轮次。")}
            </p>}
            {/* Content ... */}
            <div className="flex flex-col gap-6">
                <Tabs selectedKey={selectedRound ?? undefined} onSelectionChange={(key) => setSelectedRound(key as string)}>
                    <Tabs.ListContainer className="w-fit max-w-full">
                        <Tabs.List aria-label="Rounds" className="w-fit max-w-full">
                            {roundInfo.map((item) => (
                                <Tabs.Tab key={item.stage_name} id={item.stage_name} className="whitespace-nowrap">
                                    <span>{item.stage_name}</span>
                                    <Tabs.Indicator/>
                                </Tabs.Tab>
                            ))}
                        </Tabs.List>
                    </Tabs.ListContainer>

                    {roundInfo.map((item) => {
                        const schedulesForRound = scheduleInfo
                            .map((schedule, index) => ({schedule, originalIndex: index}))
                            .filter(({schedule}) => schedule.stage_name === item.stage_name && isScheduleVisible(schedule));
                        // Keep cards in their current order while times are edited.
                        const scheduleCards = schedulesForRound.flatMap(entry => (entry.schedule.possible_pairings?.length
                            ? entry.schedule.possible_pairings : [undefined]).map((possiblePairing, possibilityIndex) => ({...entry, possiblePairing, possibilityIndex})));

                        return (
                            <Tabs.Panel key={item.stage_name} id={item.stage_name} className="pt-6">
                                <div className="flex flex-col gap-4">
                                    {!schedulesForRound.length && scheduleInfo.some(s => s.stage_name === item.stage_name && s.is_future_pending) && <p className="text-sm text-default-500">{t("前置轮次全部结束后，本轮已确定的比赛及可安排的候选对阵会自动显示。")}</p>}
                                    {scheduleCards.map(({schedule, originalIndex, possiblePairing, possibilityIndex}) => (
                                        <ScheduleCard
                                            key={`${schedule.match_id}:${possibilityIndex}`}
                                            index={originalIndex}
                                            schedule={schedule}
                                            staffMembers={staffMembers}
                                            participants={participantsSource}
                                            onChange={(newData: Schedule) => updateSchedule(originalIndex, newData)}
                                            onDelete={() => removeSchedule(originalIndex)}
                                            isTeamMode={tournamentInfo?.is_group && !isSoloRound}
                                            possiblePairing={possiblePairing}
                                        />
                                    ))}
                                    <Button variant="secondary" size="sm" className="h-10 border-2 border-dashed" onPress={addSchedule}>
                                        <span className="flex items-center gap-2 text-sm">
                                            <PlusIcon/>
                                            <span>{item.is_lobby ? t("添加 Lobby") : t("手动添加比赛")}</span>
                                        </span>
                                    </Button>
                                </div>
                            </Tabs.Panel>
                        );
                    })}
                </Tabs>
            </div>

            {(currentRoundInfo?.is_lobby || isSoloRound) && (
                <div className="rounded-xl border border-warning/20 bg-warning/5 p-4 text-sm">
                    <p>「{selectedRound}{t("」的 MP 链接可提前填写。新增或修改链接后，比赛链接、成绩和排名会保持未公开；发布赛程不会公开这些结果。")}</p>
                    <Link className="mt-2 inline-block font-medium text-primary" href={`${tournamentManagementPath(tournamentName)}/statistics`}>
                        {t("前往统计管理，预览并确认公开本轮结果 →")}
                    </Link>
                </div>
            )}

            {/* Footer ... */}
            {(roundInfo.length > 0 || errMsg) && <Card
                variant="secondary"
                className="border border-default-200 bg-background/90 shadow-2xl backdrop-blur-md dark:border-white/10 dark:bg-zinc-900/90">
                <Card.Content className="flex flex-row items-center justify-between px-6 py-4">
                    <div className="text-danger font-medium text-sm animate-pulse">{errMsg &&
                        <span>⚠️ {t.feedback(errMsg)}</span>}</div>
                    <DraftSaveActions
                        pendingAction={pendingAction}
                        canPublish={canPublish}
                        publishLabel={isApproved ? t("保存并发布") : t("保存并提交审核")}
                        onSave={() => handleSave("save")}
                        onPublish={() => handleSave("publish")}
                    />
                </Card.Content>
            </Card>}
        </div>
    );
}

// --- 子组件：赛程卡片 ---
// 接收 participants (参赛单位) 和 staffMembers (工作人员) 分开处理
const ScheduleCard = ({index, schedule, staffMembers, participants, onChange, onDelete, isTeamMode, possiblePairing}: {
    index: number;
    schedule: Schedule;
    staffMembers: Player[];
    participants: Player[] | Team[];
    onChange: (schedule: Schedule) => void;
    onDelete: () => void;
    isTeamMode?: boolean;
    possiblePairing?: SchedulePairing;
}) => {
    const t = useTranslations();
    const hasMounted = useHasMounted();
    const locale = useLocale();
    const matchUrls = schedule.match_url?.length ? schedule.match_url : [""];
    const matchTime = possiblePairing ? getPairingTime(schedule, possiblePairing) : schedule.match_time;
    const changeTime = (time: string | null) => {
        const pair = possiblePairing ?? {team1: schedule.team1 ?? "", team2: schedule.team2 ?? ""};
        const hasOption = schedule.possible_match_times?.some(item => item.team1 === pair.team1 && item.team2 === pair.team2);
        const updated = possiblePairing || hasOption ? setPairingTime(schedule, pair, time) : schedule;
        onChange(possiblePairing ? updated : {...updated, match_time: time});
    };

    const title = schedule.is_lobby
        ? (schedule.name || t("未命名 Lobby"))
        : `${possiblePairing?.team1 || schedule.team1 || schedule.team1_placeholder || t("待定")} vs ${possiblePairing?.team2 || schedule.team2 || schedule.team2_placeholder || t("待定")}`;
    const subtitle = hasMounted && matchTime
        ? formatLocalDateTime(matchTime, {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        }, locale) ?? t("时间格式无效")
        : "时间未定";
    const utcTime = formatUtcDateTime(matchTime) ?? "时间未定";

    return (
        <Card
            className="overflow-hidden p-1 shadow-sm transition-colors">
            <Accordion className="px-0">
                <Accordion.Item id="details" className="group">
                    <Accordion.Heading>
                        <Accordion.Trigger className="px-6 py-5 text-left">
                            <div className="flex w-full items-center justify-between gap-4 pr-2">
                                <div className="flex flex-col">
                                    <span className="text-lg font-bold text-foreground">{title}</span>
                                    {schedule.is_possible && <span className="mt-1 text-xs text-default-500">{t("可能对阵 ·")} {schedule.draw_match_id} {t("· 可分别安排时间，赛果确定后沿用实际对阵的时间")}</span>}
                                    {schedule.is_conditional && <span className="mt-1 text-xs text-warning">{t("条件比赛：败者组冠军赢得首场总决赛后进行")}</span>}
                                    {schedule.is_automatic_advance && <span className="mt-1 text-xs text-warning">{t("轮空条目：请从对阵管理生成赛程草稿清理")}</span>}
                                    <Tooltip>
                                        <Tooltip.Trigger className="mt-1 w-fit cursor-help font-mono text-xs text-default-400">
                                            {t(subtitle)}
                                        </Tooltip.Trigger>
                                        <Tooltip.Content>{t(utcTime)}</Tooltip.Content>
                                    </Tooltip>
                                </div>
                                {!schedule.is_lobby && (
                                    <Chip size="sm" color={schedule.is_winner_bracket ? "success" : "danger"} variant="soft"
                                          className="border-none">
                                        {schedule.is_winner_bracket ? t("胜者组") : t("败者组")}
                                    </Chip>
                                )}
                            </div>
                            <Accordion.Indicator/>
                        </Accordion.Trigger>
                    </Accordion.Heading>
                    <Accordion.Panel>
                        <Accordion.Body className="px-6 pb-6 pt-2">
                            <div className="flex flex-col gap-6">
                                <Separator className="opacity-50"/>

                        {/* 1. 基础信息 */}
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                            {schedule.is_lobby ? (
                                <TextField isRequired>
                                    <Label>{t("Lobby 名称")}</Label>
                                    <Input variant="secondary" value={schedule.name ?? ""}
                                           onChange={e => onChange({...schedule, name: e.target.value})}/>
                                </TextField>
                            ) : (
                                <div className="flex items-center gap-2 lg:col-span-2">
                                    <Switch
                                        size="sm"
                                        className="py-2"
                                        aria-label={t("胜者组比赛")}
                                        isSelected={Boolean(schedule.is_winner_bracket)}
                                        onChange={(isSelected) => {
                                            onChange({
                                                ...schedule,
                                                is_winner_bracket: isSelected
                                            });
                                        }}
                                    >
                                        <Switch.Content>
                                            <Switch.Control>
                                                <Switch.Thumb/>
                                            </Switch.Control>
                                            <span className="text-sm">{t("胜者组比赛")}</span>
                                        </Switch.Content>
                                    </Switch>
                                    <FieldHelp label={t("胜败组说明")}>{t("双败比赛按对阵图选择所属组：开启为胜者组，关闭为败者组。单败比赛保持开启。")}</FieldHelp>
                                </div>
                            )}
                            <div className="flex gap-2 lg:col-span-2">
                                <TextField isRequired className="w-full">
                                    <div className="flex items-center gap-1">
                                        <Label>{t("比赛时间")}</Label>
                                        <FieldHelp label={t("比赛时区说明")}>{t("按当前设备的当地时间填写。观众会看到换算为自己当地时区的开赛时间。")}</FieldHelp>
                                    </div>
                                    <Input
                                        type="datetime-local"
                                        variant="secondary"
                                        value={hasMounted ? utcDateTimeToLocalInput(matchTime) : ""}
                                        onChange={e => {
                                            const val = e.target.value;
                                            if (!val) {
                                                changeTime(null);
                                                return;
                                            }

                                            const utcValue = localDateTimeInputToUtc(val);
                                            if (utcValue) changeTime(utcValue);
                                        }}
                                    />
                                </TextField>
                            </div>
                        </div>

                        {/* 2. 对阵与人员 */}
                        {!schedule.is_lobby ? (
                            <div
                                className="rounded-xl border border-default-200 bg-default-100 p-4 dark:border-white/5 dark:bg-zinc-800/50">
                                <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-2">
                                    <div className="flex flex-col gap-2">
                                        <span className="text-sm text-default-500">Team 1 (Blue)</span>
                                        {schedule.is_possible || schedule.team1_from_draw ? <p className="rounded-lg bg-default-200 p-3 text-sm">{possiblePairing?.team1 || schedule.team1 || schedule.team1_placeholder || t("待定")}</p> : <TeamSelect
                                            label={isTeamMode ? t("选择队伍") : t("选择选手")}
                                            items={participants}
                                            selectedKey={schedule.team1}
                                            onSelectionChange={(key: string) => onChange({
                                                ...schedule,
                                                team1: key as string
                                            })}
                                        />}
                                        <TextField isDisabled={schedule.is_possible}>
                                            <Label>{t("分数")}</Label>
                                            <Input type="number" placeholder="0" variant="secondary"
                                                   value={schedule.team1_score?.toString() ?? ""} onChange={e => onChange({
                                                ...schedule,
                                                team1_score: parseInt(e.target.value) || 0
                                            })}/>
                                        </TextField>
                                    </div>
                                    <div className="flex flex-col gap-2">
                                        <span className="text-sm text-default-500">Team 2 (Red)</span>
                                        {schedule.is_possible || schedule.team2_from_draw ? <p className="rounded-lg bg-default-200 p-3 text-sm">{possiblePairing?.team2 || schedule.team2 || schedule.team2_placeholder || t("待定")}</p> : <TeamSelect
                                            label={isTeamMode ? t("选择队伍") : t("选择选手")}
                                            items={participants}
                                            selectedKey={schedule.team2}
                                            onSelectionChange={(key: string) => onChange({
                                                ...schedule,
                                                team2: key as string
                                            })}
                                        />}
                                        <TextField isDisabled={schedule.is_possible}>
                                            <Label>{t("分数")}</Label>
                                            <Input type="number" placeholder="0" variant="secondary"
                                                   value={schedule.team2_score?.toString() ?? ""} onChange={e => onChange({
                                                ...schedule,
                                                team2_score: parseInt(e.target.value) || 0
                                            })}/>
                                        </TextField>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="flex flex-col gap-2">
                                <span className="text-sm font-medium text-foreground">{t("选手名单")}</span>
                                <MultiSelect
                                    items={participants}
                                    selectedKeys={schedule.participants || []}
                                    onSelectionChange={(keys: string[]) => onChange({...schedule, participants: keys})}
                                    placeholder={isTeamMode ? t("添加人员") : t("添加人员")}
                                />
                            </div>
                        )}

                        {/* 3. Staff 配置 (使用 staffMembers) */}
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                            <div className="flex flex-col gap-2">
                                        <span className="text-sm font-medium text-foreground">{t("裁判")}</span>
                                <MultiSelect items={staffMembers.filter(m => m.referee)}
                                             selectedKeys={schedule.referee || []}
                                             onSelectionChange={(keys: string[]) => onChange({...schedule, referee: keys})}/>
                            </div>
                            <div className="flex flex-col gap-2">
                                        <span className="text-sm font-medium text-foreground">{t("解说")}</span>
                                <MultiSelect items={staffMembers.filter(m => m.commentator)}
                                             selectedKeys={schedule.commentators || []}
                                             onSelectionChange={(keys: string[]) => onChange({
                                                 ...schedule,
                                                 commentators: keys
                                             })}/>
                            </div>
                            <div className="flex flex-col gap-2">
                                        <span className="text-sm font-medium text-foreground">{t("直播")}</span>
                                <MultiSelect items={staffMembers.filter(m => m.streamer)}
                                             selectedKeys={schedule.streamer || []}
                                             onSelectionChange={(keys: string[]) => onChange({
                                                 ...schedule,
                                                 streamer: keys
                                             })}/>
                            </div>
                        </div>

                        {/* 4. 链接管理 ... (保持不变) */}
                        <div className="flex flex-col gap-2">
                            <span className="text-sm font-medium text-foreground">{t("比赛链接")}</span>
                            <span className="text-xs text-default-500">{t("仅支持 osu! MP 房间链接，不支持谱面链接。保存草稿后会自动同步当前轮次的 MP 成绩；启用结果公开控制的轮次需在统计管理中确认公开。")}</span>
                            {matchUrls.map((url: string, i: number) => (
                                <div key={i} className="flex items-center gap-2">
                                    <TextField className="flex-1" isInvalid={!!getMatchUrlError(url)}>
                                        <Input aria-label={t("MP 链接 {0}", i + 1)} variant="secondary" value={url} placeholder="https://osu.ppy.sh/community/matches/..."
                                               onChange={e => {
                                                const newUrls = [...matchUrls];
                                                newUrls[i] = e.target.value;
                                                onChange({...schedule, match_url: newUrls});
                                               }}/>
                                        <FieldError>{t(getMatchUrlError(url))}</FieldError>
                                    </TextField>
                                    {i === matchUrls.length - 1 ? (
                                        <Button isIconOnly className="shrink-0" size="sm" variant="secondary" onPress={() => onChange({
                                            ...schedule,
                                            match_url: [...matchUrls, ""]
                                        })}>+</Button>
                                    ) : (
                                        <Button isIconOnly className="shrink-0" size="sm" variant="secondary" onPress={() => onChange({
                                            ...schedule,
                                            match_url: matchUrls.filter((_: string, idx: number) => idx !== i)
                                        })}>-</Button>
                                    )}
                                </div>
                            ))}
                        </div>

                        <div className="flex justify-end pt-4">
                            <Button onPress={onDelete}  variant="danger">
                                <TrashIcon/>
                                <span>{schedule.is_possible ? t("删除这场所有可能对阵") : t("删除此赛程")}</span>
                            </Button>
                        </div>
                    </div>
                        </Accordion.Body>
                    </Accordion.Panel>
                </Accordion.Item>
            </Accordion>
        </Card>
    );
}

// --- 通用组件：单选队伍 ---
const TeamSelect = ({items, selectedKey, onSelectionChange, label}: {
    items: (Player | Team)[];
    selectedKey: string;
    onSelectionChange: (key: string) => void;
    label: string;
}) => {
    const t = useTranslations();
    const [inputValue, setInputValue] = useState("");
    const {contains} = useFilter({sensitivity: 'base'});
    const filteredItems = items.filter((item) => contains(item.name, inputValue));

    const onInputChange = (value: string) => {
        setInputValue(value);
    };

    const handleSelectionChange = (key: Key | null) => {
        if (!key) {
            return;
        }

        const nextKey = String(key);
        const selectedItem = items.find((item) => item.name === nextKey);
        setInputValue(selectedItem?.name ?? nextKey);
        onSelectionChange(nextKey);
    };

    return (
        <Autocomplete
            aria-label={t(label)}
            className="w-full"
            variant="secondary"
            value={selectedKey || null}
            onChange={handleSelectionChange}
            onClear={() => {
                setInputValue("");
                onSelectionChange("");
            }}
            selectionMode="single"
        >
            <Label>{t(label)}</Label>
            <Autocomplete.Trigger>
                <Autocomplete.Value>
                    {({defaultChildren, isPlaceholder, state}) => {
                        if (isPlaceholder || state.selectedItems.length === 0) {
                            return defaultChildren;
                        }

                        const selectedItem = items.find((item) => item.name === state.selectedItems[0]?.key);
                        if (!selectedItem) {
                            return defaultChildren;
                        }

                        return (
                            <div className="flex items-center gap-2">
                                <Avatar className="size-4" size="sm">
                                    <Avatar.Image src={"icon_url" in selectedItem ? (selectedItem.icon_url ?? "https://a.ppy.sh/") : `https://a.ppy.sh/${(selectedItem as Player).uid}`}/>
                                    <Avatar.Fallback>{selectedItem.name?.[0] ?? "?"}</Avatar.Fallback>
                                </Avatar>
                                <span>{selectedItem.name}</span>
                            </div>
                        );
                    }}
                </Autocomplete.Value>
                <Autocomplete.ClearButton/>
                <Autocomplete.Indicator/>
            </Autocomplete.Trigger>
            <Autocomplete.Popover>
                <Autocomplete.Filter filter={contains} inputValue={inputValue} onInputChange={onInputChange}>
                    <SearchField autoFocus name="team-search" variant="secondary">
                        <SearchField.Group>
                            <SearchField.SearchIcon/>
                            <SearchField.Input placeholder={t("搜索{0}...", t(label))}/>
                            <SearchField.ClearButton/>
                        </SearchField.Group>
                    </SearchField>
                    <ListBox renderEmptyState={() => <EmptyState>{t("没有匹配项")}</EmptyState>}>
                        {filteredItems.map((item) => (
                            <ListBox.Item key={item.name} id={item.name} textValue={item.name}>
                                <Avatar size="sm">
                                    <Avatar.Image src={"icon_url" in item ? (item.icon_url ?? "https://a.ppy.sh/") : `https://a.ppy.sh/${(item as Player).uid}`}/>
                                    <Avatar.Fallback>{item.name?.[0] ?? "?"}</Avatar.Fallback>
                                </Avatar>
                                <div className="flex flex-col">
                                    <Label>{item.name}</Label>
                                    <Description>{"uid" in item ? `#${item.uid}` : t("队伍")}</Description>
                                </div>
                                <ListBox.ItemIndicator/>
                            </ListBox.Item>
                        ))}
                    </ListBox>
                </Autocomplete.Filter>
            </Autocomplete.Popover>
        </Autocomplete>
    )
}

// --- 通用组件：多选 Staff/Player ---
// 这是一个简化的多选实现，实际上 HeroUI 的 Autocomplete 暂不支持多选，这里用 Input + Chip 模拟，或者你可以用 Select multiple
const MultiSelect = ({items, selectedKeys, onSelectionChange, placeholder = "添加人员"}: {
    items: (Player | Team)[];
    selectedKeys: string[];
    onSelectionChange: (keys: string[]) => void;
    placeholder?: string;
}) => {
    const t = useTranslations();
    const [inputVal, setInputVal] = useState("");
    const [isOpen, setIsOpen] = useState(false);

    const {contains} = useFilter({sensitivity: 'base'});
    const filteredItems = items.filter((item) => contains(item.name, inputVal));

    const handleSelectionChange = (key: Key | null) => {
        if (!key) return;

        const keyString = key.toString();

        // 如果未包含，则添加
        if (!selectedKeys.includes(keyString)) {
            onSelectionChange([...selectedKeys, keyString]);
        }

        requestAnimationFrame(() => {
            setInputVal("");
            setIsOpen(true);
        });
    };

    const itemMap = new Map<string, Player | Team>(items.map((item) => [item.name, item]));

    return (
        <div
            className="flex min-h-[40px] flex-wrap items-center gap-2 rounded-lg border border-default-200 bg-default-100 p-2 dark:border-white/10 dark:bg-zinc-800/50">
            {selectedKeys.map((key: string) => {
                const item = itemMap.get(key);
                return (
                    <Chip key={key} color="default" variant="primary" size="sm">
                        <span className="flex items-center gap-2 text-foreground">
                            <Avatar size="sm" className="size-5 shrink-0">
                                <Avatar.Image src={item && "icon_url" in item ? item.icon_url : `https://a.ppy.sh/${(item as Player)?.uid}`}/>
                                <Avatar.Fallback>{key[0] ?? "?"}</Avatar.Fallback>
                            </Avatar>
                            <span className="max-w-40 truncate">{key}</span>
                            <button
                                type="button"
                                className="text-foreground/70 transition-opacity hover:opacity-70"
                                onClick={() => onSelectionChange(selectedKeys.filter((k: string) => k !== key))}
                                aria-label={t("移除 {0}", key)}
                            >
                                ×
                            </button>
                        </span>
                    </Chip>
                );
            })}

            <Autocomplete
                aria-label="Add"
                className="min-w-[140px] flex-1"
                variant="secondary"
                value={null}
                isOpen={isOpen}
                onOpenChange={setIsOpen}
                onChange={handleSelectionChange}
                onClear={() => {
                    setInputVal("");
                    setIsOpen(true);
                }}
                selectionMode="single"
            >
                <Autocomplete.Trigger className="flex min-h-8 w-full items-center justify-between gap-2 border-none bg-transparent px-2 py-1.5 shadow-none data-[hover=true]:bg-transparent data-[focus-visible=true]:ring-0 dark:bg-transparent">
                    <Autocomplete.Value className="flex-1">
                        {() => <span className="flex min-h-5 items-center text-sm text-default-400">{t(placeholder)}</span>}
                    </Autocomplete.Value>
                    <Autocomplete.Indicator className="shrink-0 text-lg text-default-500"/>
                </Autocomplete.Trigger>
                <Autocomplete.Popover>
                    <Autocomplete.Filter filter={contains} inputValue={inputVal} onInputChange={setInputVal}>
                        <SearchField autoFocus name="multi-select-search" variant="secondary">
                            <SearchField.Group>
                                <SearchField.SearchIcon/>
                                <SearchField.Input placeholder={t(placeholder)}/>
                                <SearchField.ClearButton/>
                            </SearchField.Group>
                        </SearchField>
                        <ListBox renderEmptyState={() => <EmptyState>{t("没有匹配项")}</EmptyState>}>
                            {filteredItems.map((item) => (
                                <ListBox.Item key={item.name} id={item.name} textValue={item.name}>
                                    <Avatar size="sm">
                                        <Avatar.Image src={"icon_url" in item ? (item.icon_url ?? "https://a.ppy.sh/") : `https://a.ppy.sh/${(item as Player).uid}`}/>
                                        <Avatar.Fallback>{item.name?.[0] ?? "?"}</Avatar.Fallback>
                                    </Avatar>
                                    <div className="flex flex-col">
                                        <Label>{item.name}</Label>
                                        <Description>{"uid" in item ? `#${item.uid}` : t("队伍")}</Description>
                                    </div>
                                    <ListBox.ItemIndicator/>
                                </ListBox.Item>
                            ))}
                        </ListBox>
                    </Autocomplete.Filter>
                </Autocomplete.Popover>
            </Autocomplete>
        </div>
    )
}

interface Schedule {
    draw_match_id?: string;
    team1_placeholder?: string | null;
    team1_from_draw?: boolean;
    team2_from_draw?: boolean;
    team2_placeholder?: string | null;
    is_possible?: boolean;
    is_future_pending?: boolean;
    is_conditional?: boolean;
    is_automatic_advance?: boolean;
    possible_pairings?: SchedulePairing[];
    possible_match_times?: SchedulePairing[] | null;
    tournament_name: string;
    stage_name: string;
    match_id: string;
    is_lobby: boolean;
    is_winner_bracket: boolean;
    name?: string;
    match_time: string | null;
    match_url: string[];
    referee?: string[];
    streamer?: string[];
    commentators?: string[];
    participants?: string[];
    team1: string;
    team2: string;
    team1_score?: number;
    team2_score?: number;
    team1_warmup?: number;
    team2_warmup?: number;
}

interface StagePlaySyncResult {
    ok: boolean;
    matches_processed: number;
}

function getStageMatchUrls(schedules: Schedule[], stageName?: string): string[] {
    return schedules
        .filter((schedule) => schedule.stage_name === stageName)
        .flatMap((schedule) => schedule.match_url ?? [])
        .map((url) => url.trim())
        .filter(Boolean);
}

async function syncStagePlays(
    tournamentName: string,
    stageName: string,
    matchUrls: string[],
): Promise<StagePlaySyncResult> {
    const query = new URLSearchParams({
        tournament_name: tournamentName,
        stage_name: stageName,
    });
    const response = await fetch(`${siteConfig.backend_url}/api/get-stage-plays?${query}`, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({match_urls: normalizeMatchUrls(matchUrls)}),
        credentials: "include",
        cache: "no-store",
    });
    if (!response.ok) {
        let message = `请求失败 (${response.status})`;
        try {
            const payload = await response.json();
            if (payload.detail) message = String(payload.detail);
        } catch {
            // Keep the status-based fallback for non-JSON responses.
        }
        throw new Error(message);
    }
    return response.json();
}

async function getPlayers(tournament_name: string, revalidate_time: number = 0): Promise<TournamentPlayers> {
    const res = await fetch(siteConfig.backend_url + '/api/players?tournament_name=' + encodeURIComponent(tournament_name),
        {next: {revalidate: revalidate_time}})
    return await res.json()
}
