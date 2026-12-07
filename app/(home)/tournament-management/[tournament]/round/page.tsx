"use client";
import {tournamentNameFromParam} from "@/lib/tournament_routes";
import {useTranslations} from "@/components/language";
import {ManagementSkeleton} from "@/components/page_skeleton";
import React, {useCallback, useContext, useEffect, useState} from "react";
import CurrentUserContext from "@/app/user_context";
import {Button, Card, FieldError, Input, Label, Switch, TextField} from "@heroui/react";
import {useRouter} from "next/navigation";
import {TournamentInfo} from "@/components/homepage";
import {canPublishManagedTournament, resolveManagedTournament} from "@/lib/tournament_management";
import {getDraftSection, publishTournamentDraft, saveDraftSection} from "@/lib/tournament_drafts";
import {DraftAction, DraftSaveActions} from "@/components/draft_save_actions";
import {FieldHelp} from "@/components/field_help";
import {ScheduleManagementNav} from "@/components/schedule_management_nav";
import {ManagementBackLink} from "@/components/management_back_link";
const PlusIcon = () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
         strokeLinecap="round" strokeLinejoin="round">
        <line x1="12" y1="5" x2="12" y2="19"/>
        <line x1="5" y1="12" x2="19" y2="12"/>
    </svg>);
const TrashIcon = () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
         strokeLinecap="round" strokeLinejoin="round">
        <polyline points="3 6 5 6 21 6"/>
        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
    </svg>);
const RoundIcon = () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
         strokeLinecap="round" strokeLinejoin="round">
        <line x1="8" y1="6" x2="21" y2="6"/>
        <line x1="8" y1="12" x2="21" y2="12"/>
        <line x1="8" y1="18" x2="21" y2="18"/>
        <line x1="3" y1="6" x2="3.01" y2="6"/>
        <line x1="3" y1="12" x2="3.01" y2="12"/>
        <line x1="3" y1="18" x2="3.01" y2="18"/>
    </svg>);

export default function EditRoundPage(props: { params: Promise<{ tournament: string }> }) {
    const t = useTranslations();
    const params = React.use(props.params);
    const tournamentName = tournamentNameFromParam(params.tournament);
    const currentUser = useContext(CurrentUserContext);
    const router = useRouter();

    const [formData, setFormData] = useState<TournamentRoundInfo[]>([]);
    const [tournamentInfo, setTournamentInfo] = useState<TournamentInfo | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [pendingAction, setPendingAction] = useState<DraftAction | null>(null);
    const [dirty, setDirty] = useState(false);
    const [errMsg, setErrMsg] = useState('');
    const [canPublish, setCanPublish] = useState(false);
    const [isApproved, setIsApproved] = useState(false);

    const createInitialFormData = useCallback((): TournamentRoundInfo => ({
        tournament_name: tournamentName,
        stage_name: '',
        start_time: undefined,
        is_lobby: false
    }), [tournamentName]);

    useEffect(() => {
        const fetchData = async () => {
            if (currentUser?.isLoading) return;
            if (currentUser?.currentUser?.uid) {
                try {
                    const [managedTournament, roundDraft, metaDraft] = await Promise.all([
                        resolveManagedTournament(currentUser.currentUser.uid, tournamentName),
                        getDraftSection<TournamentRoundInfo[]>(tournamentName, "rounds"),
                        getDraftSection<TournamentInfo>(tournamentName, "meta"),
                    ]);
                    setCanPublish(canPublishManagedTournament(managedTournament, currentUser.currentUser.uid));
                    setIsApproved(managedTournament?.status === "approved");
                    const data = roundDraft.data;
                    setFormData(data.length > 0 ? data : [{
                        tournament_name: tournamentName,
                        stage_name: '',
                        start_time: undefined,
                        is_lobby: false
                    }]);
                    setTournamentInfo(metaDraft.data);
                } catch (e) {
                    setErrMsg("加载失败，请刷新重试");
                } finally {
                    setIsLoading(false);
                }
            }
        };
        fetchData();
    }, [currentUser, tournamentName]);

    const handleUpdateTournament = async (action: DraftAction) => {
        setErrMsg('');
        if (formData.some(round => !round.stage_name.trim())) {
            setErrMsg('请输入轮次名称');
            return;
        }
        if (formData.some(({is_lobby, best_of}) => !is_lobby && best_of != null &&
            (!Number.isInteger(best_of) || best_of < 3 || best_of > 23 || best_of % 2 === 0))) {
            setErrMsg("BO 必须为 3–23 之间的奇数");
            return;
        }
        const missingDate = formData.findIndex(round => !round.start_time);
        if (missingDate !== -1) {
            setErrMsg('请补全轮次的开始日期');
            document.getElementById(`round-start-${missingDate}`)?.focus();
            return;
        }

        const shouldPublish = action === "publish";
        let draftSaved = false;
        setPendingAction(action);
        try {
            await saveDraftSection(tournamentName, "rounds", formData);
            draftSaved = true;
            setDirty(false);
            if (!shouldPublish) {
                alert(t("轮次草稿已保存，公开页面尚未更新"));
                return;
            }

            const result = await publishTournamentDraft(tournamentName, {sections: ["rounds"]});
            alert(result.message);
        } catch (e) {
            const message = e instanceof Error ? e.message : "网络错误";
            setErrMsg(draftSaved ? `轮次草稿已保存，但发布失败：${message}` : `保存失败：${message}`);
        } finally {
            setPendingAction(null);
        }
    }

    const updateRound = (index: number, newData: TournamentRoundInfo) => {
        const newFormData = [...formData];
        newFormData[index] = newData;
        setFormData(newFormData);
        setDirty(true);
    };

    const removeRound = (index: number) => {
        const newFormData = [...formData];
        newFormData.splice(index, 1);
        setFormData(newFormData);
        setDirty(true);
    };

    if (isLoading || currentUser?.isLoading) return <ManagementSkeleton page="round"/>;

    return (
        <div className="w-full max-w-5xl mx-auto px-4 py-8 flex flex-col gap-8 pb-32">

            {/* Header: 修复边框颜色 */}
            <div className="flex flex-col gap-2 border-b border-default-200 dark:border-white/5 pb-6">
                <div className="flex items-center gap-3 text-default-500 text-sm mb-1">
                    <ManagementBackLink tournament={tournamentName}/>
                    <span>/</span>
                    <span>{tournamentName}</span>
                </div>
                {/* 修复：text-white -> text-foreground */}
                <h1 className="text-3xl font-black tracking-tight text-foreground flex items-center gap-3">
                    <RoundIcon/>
                    {t("轮次管理")}
                </h1>
                <p className="text-default-500">{t("配置比赛的各个阶段（如：资格赛、小组赛、淘汰赛），可保存为草稿或直接发布。")}</p>
            </div>

            <ScheduleManagementNav tournament={tournamentName} current="round" canEditRounds={canPublish} dirty={dirty} busy={pendingAction !== null}/>

            {/* Form List */}
            <div className="flex flex-col gap-6">
                {formData.map((round, index) => (
                    <RoundCard
                        key={index}
                        index={index}
                        roundData={round}
                        isGroup={tournamentInfo?.is_group ?? false}
                        onChange={(newData) => updateRound(index, newData)}
                        onDelete={() => removeRound(index)}
                    />
                ))}

                {/* Add Button: 修复 hover 效果和边框颜色 */}
                <Button
                    fullWidth
                    variant="outline"
                    onPress={() => {setFormData((prev) => [...prev, createInitialFormData()]); setDirty(true);}}
                    className="h-16 border-dashed text-default-500 hover:text-primary"
                >
                    <PlusIcon/>
                    <span className="font-bold">{t("添加新轮次")}</span>
                </Button>
            </div>

            <Card
                variant="secondary"
                className="border border-default-200 bg-background/90 backdrop-blur-md shadow-2xl dark:border-white/10 dark:bg-zinc-900/90">
                <Card.Content className="flex flex-row items-center justify-between gap-4 px-6 py-4">
                    <div className="flex items-center gap-4">
                        <Button variant="ghost" onPress={() => router.back()}>{t("取消")}</Button>
                        <div className="text-danger font-medium text-sm animate-pulse">
                            {errMsg && <span>⚠️ {t.feedback(errMsg)}</span>}
                        </div>
                    </div>
                    <DraftSaveActions
                        pendingAction={pendingAction}
                        canPublish={canPublish}
                        publishLabel={isApproved ? t("保存并发布") : t("保存并提交审核")}
                        onSave={() => handleUpdateTournament("save")}
                        onPublish={() => handleUpdateTournament("publish")}
                    />
                </Card.Content>
            </Card>
        </div>
    );
}

// --- 子组件：轮次卡片 (UI 适配核心) ---
interface RoundCardProps {
    index: number;
    roundData: TournamentRoundInfo;
    isGroup: boolean;
    onChange: (data: TournamentRoundInfo) => void;
    onDelete: () => void;
}

const RoundCard = ({index, roundData, isGroup, onChange, onDelete}: RoundCardProps) => {
    const t = useTranslations();
    return (
        <Card className="transition-colors shadow-sm">
            <Card.Header className="flex flex-row items-center justify-between border-b border-default-200 px-6 py-4 dark:border-white/5">
                <div className="flex items-center gap-3">
                    <div className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/20 text-xs font-bold text-primary">
                        {index + 1}
                    </div>
                    <span className="font-bold text-foreground">
                        {roundData.stage_name || t("新轮次")}
                    </span>
                </div>
                <Button
                    isIconOnly
                    size="sm"
                    variant="ghost"
                    onPress={onDelete}
                    className="text-danger opacity-60 hover:bg-danger/10 hover:opacity-100"
                    aria-label={t("删除轮次")}
                >
                    <TrashIcon/>
                </Button>
            </Card.Header>

            <Card.Content className="p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-6 items-start">
                    <div className={roundData.is_lobby ? "lg:col-span-6" : "lg:col-span-4"}>
                        <TextField isRequired isInvalid={!roundData.stage_name} validationBehavior="aria">
                            <Label>{t("轮次名称")}</Label>
                            <Input
                                fullWidth
                                variant="secondary"
                                placeholder={t("例如：Qualifiers / Round of 16")}
                                value={roundData.stage_name}
                                onChange={e => onChange({...roundData, stage_name: e.target.value})}
                            />
                            <FieldError>{t("请输入轮次名称")}</FieldError>
                        </TextField>
                    </div>

                    {!roundData.is_lobby && <div className="lg:col-span-2">
                        <TextField>
                            <div className="flex items-center gap-1">
                                <Label>{t("BO（可留空）")}</Label>
                                <FieldHelp label={t("BO 说明")}>{t("填写 3 到 23 之间的奇数。例如 BO7 表示七局四胜，同一轮次的对阵共用这个设置。")}</FieldHelp>
                            </div>
                            <Input type="number" min={3} max={23} step={2} variant="secondary"
                                placeholder={t("待定")} value={roundData.best_of ?? ""}
                                onChange={event => onChange({...roundData, best_of: event.target.value ? Number(event.target.value) : null})}/>
                        </TextField>
                    </div>}

                    <div className="lg:col-span-4">
                        <TextField id={`round-start-${index}`} isRequired isInvalid={!roundData.start_time} validationBehavior="aria">
                            <div className="flex items-center gap-1">
                                <Label>{t("开始日期")}</Label>
                                <FieldHelp label={t("轮次开始日期说明")}>{t("填写这一轮从哪天开始。每场比赛的具体日期和时间在「比赛安排」里设置。")}</FieldHelp>
                            </div>
                            <Input
                                fullWidth
                                type="date"
                                variant="secondary"
                                value={roundData.start_time || ''}
                                onChange={e => onChange({...roundData, start_time: e.target.value || undefined})}
                            />
                            <FieldError>{t("请输入开始日期")}</FieldError>
                        </TextField>
                    </div>

                    <div className="lg:col-span-2 flex h-full items-end">
                        <div className="flex flex-col gap-2">
                            <div className="flex items-center gap-1 text-small text-default-500">
                                <span>{t("类型设置")}</span>
                                <FieldHelp label={t("轮次类型说明")}>
                                    <p>{t("开启「资格赛」后，按房间（Lobby）安排赛程；关闭时，按双方对阵安排比赛。")}</p>
                                    {isGroup && <p className="mt-1">{t("团队赛开启「单人资格赛」后，本轮按选手个人排赛和统计成绩。")}</p>}
                                </FieldHelp>
                            </div>
                            <Switch
                                aria-label={t("资格赛")}
                                className="py-2"
                                isSelected={Boolean(roundData.is_lobby)}
                                size="sm"
                                onChange={(isSelected) =>
                                    onChange({...roundData, is_lobby: isSelected})
                                }
                            >
                                <Switch.Content>
                                    <Switch.Control>
                                        <Switch.Thumb/>
                                    </Switch.Control>
                                    <span className="text-small text-foreground">{t("资格赛")}</span>
                                </Switch.Content>
                            </Switch>
                            {isGroup && (
                                <Switch
                                    aria-label={t("单人资格赛")}
                                    className="py-2"
                                    isSelected={Boolean(roundData.is_solo_qualifier)}
                                    size="sm"
                                    onChange={(isSelected) =>
                                        onChange({...roundData, is_solo_qualifier: isSelected})
                                    }
                                >
                                    <Switch.Content>
                                        <Switch.Control>
                                            <Switch.Thumb/>
                                        </Switch.Control>
                                        <span className="text-small text-foreground">{t("单人资格赛")}</span>
                                    </Switch.Content>
                                </Switch>
                            )}
                        </div>
                    </div>
                </div>
            </Card.Content>
        </Card>
    );
}

export interface TournamentRoundInfo {
    tournament_name: string;
    stage_name: string;
    start_time?: string;
    is_lobby: boolean;
    best_of?: number | null;
    is_solo_qualifier?: boolean;
}
