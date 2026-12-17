"use client";
import {tournamentNameFromParam, tournamentManagementPath} from "@/lib/tournament_routes";
import {useTranslations} from "@/components/language";
import {MappoolEditorSkeleton} from "@/components/page_skeleton";

import {useEditBuffer, useManagementResource} from "@/lib/use_management_resource";
import React, {useContext, useEffect, useState} from "react";
import useSWR from "swr";
import NextImage from "next/image";
import {Button, Card, Input, Label, Tabs, TextArea, TextField} from "@heroui/react";
import CurrentUserContext from "@/app/user_context";
import {TournamentRoundInfo} from "@/app/(home)/tournament-management/[tournament]/round/page";
import {siteConfig} from "@/config/site";
import {useManagedTournaments} from "@/lib/use_managed_tournaments";
import {canPublishManagedTournament} from "@/lib/tournament_management";
import {getTournamentMetaDraft, getDraftSection, getMappoolDraftPreview, publishTournamentDraft, saveDraftSection} from "@/lib/tournament_drafts";
import {MappoolsComponents, Stage} from "@/components/mappools";
import {useRouter} from "next/navigation";
import {DraftAction, DraftSaveActions} from "@/components/draft_save_actions";
import {ManagementBackLink} from "@/components/management_back_link";
import {importMappoolIds, type TournamentMap} from "@/lib/mappool_import";
import {coverMapIds, fetchCoverSets} from "@/lib/mappool-covers";

const MapIcon = () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/>
        <line x1="8" y1="2" x2="8" y2="18"/>
        <line x1="16" y1="6" x2="16" y2="22"/>
    </svg>
);

const PlusIcon = () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <line x1="12" y1="5" x2="12" y2="19"/>
        <line x1="5" y1="12" x2="19" y2="12"/>
    </svg>
);

const TrashIcon = () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <polyline points="3 6 5 6 21 6"/>
        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
    </svg>
);

export default function EditTournamentMapPoolPage(props: { params: Promise<{ tournament: string }> }) {
    const t = useTranslations();
    const params = React.use(props.params);
    const tournamentName = tournamentNameFromParam(params.tournament);
    const currentUser = useContext(CurrentUserContext);
    const router = useRouter();

    const [pendingAction, setPendingAction] = useState<DraftAction | null>(null);
    const [isSyncing, setIsSyncing] = useState(false);
    const [isPreviewing, setIsPreviewing] = useState(false);
    const [errMsg, setErrMsg] = useState("");
    const uid = currentUser?.currentUser?.uid;
    const managed = useManagedTournaments(uid);
    const tournament = managed.data?.find(item => item.abbreviation === tournamentName);
    const canPublish = canPublishManagedTournament(tournament, uid);
    const isApproved = tournament?.status === "approved";

    const rounds = useManagementResource(["rounds", tournamentName], async () =>
        (await getDraftSection<TournamentRoundInfo[]>(tournamentName, "rounds")).data);
    const maps = useManagementResource(["mappool", tournamentName], async () =>
        (await getDraftSection<TournamentMap[]>(tournamentName, "mappool")).data);
    const meta = useManagementResource(["meta", tournamentName], () => getTournamentMetaDraft(tournamentName));
    const roundInfo = rounds.data ?? [];
    const tournamentInfo = meta.data;
    const {value: tournamentMaps, update: setTournamentMaps, finishEdit} = useEditBuffer(maps.data ?? []);
    const [chosenRound, setSelectedRound] = useState<string>();
    const selectedRound = roundInfo.find(round => round.stage_name === chosenRound)?.stage_name ?? roundInfo.at(-1)?.stage_name;
    const [previewStages, setPreviewStages] = useState<Stage[] | null>(null);
    const ids = coverMapIds(tournamentMaps, selectedRound);
    const [coverIds, setCoverIds] = useState(ids);
    useEffect(() => {
        const timer = setTimeout(() => setCoverIds(ids), 300);
        return () => clearTimeout(timer);
    }, [ids]);
    const {data: coverSets, isLoading: loadingCovers} = useSWR(
        coverIds ? ["mappool-covers", coverIds] as const : null,
        ([, key]) => fetchCoverSets(key),
        {keepPreviousData: true, revalidateOnFocus: false},
    );

    const handleUpdateTournament = async (action: DraftAction) => {
        setErrMsg("");
        const currentMaps = tournamentMaps.filter((m) => m.stage_name === selectedRound);
        if (!currentMaps.every((m) => m.map_id && m.mod && m.number)) {
            setErrMsg("请填写当前轮次所有地图的 ID、Mod 和序号");
            return;
        }
        if (validateModOrder(tournamentMaps)) {
            setErrMsg("同一轮次下 Mod 序号不能重复");
            return;
        }

        const shouldPublish = action === "publish";
        let draftSaved = false;
        setPendingAction(action);
        try {
            const saved = await saveDraftSection(tournamentName, "mappool", tournamentMaps);
            await maps.mutate(saved.data, {revalidate: false});
            finishEdit(tournamentMaps);
            draftSaved = true;
            setPreviewStages(null);
            if (!shouldPublish) {
                alert(t("图池草稿已保存，公开页面尚未更新"));
                return;
            }

            const result = await publishTournamentDraft(tournamentName, {sections: ["mappool"]});
            void managed.mutate();
            void maps.mutate();
            alert(result.message);
        } catch (e) {
            const message = e instanceof Error ? e.message : "网络错误";
            setErrMsg(draftSaved ? `图池草稿已保存，但发布失败：${message}` : `保存失败：${message}`);
        } finally {
            setPendingAction(null);
        }
    };

    const handlePreview = async () => {
        setErrMsg("");
        setIsPreviewing(true);
        try {
            const stages = await getMappoolDraftPreview<Stage[]>(tournamentName);
            setPreviewStages(stages);
            if (stages.length === 0) {
                setErrMsg("已保存的图池草稿暂无可预览地图；请先保存并同步谱面数据");
            }
        } catch (e) {
            setErrMsg(e instanceof Error ? e.message : "预览加载失败");
        } finally {
            setIsPreviewing(false);
        }
    };

    const handleSyncTournamentMaps = async () => {
        setErrMsg("");
        setIsSyncing(true);
        try {
            const res = await fetch(
                siteConfig.backend_url + `/api/sync-tournament-maps?tournament_name=${encodeURIComponent(tournamentName)}`,
                {
                    method: "POST",
                    credentials: "include",
                },
            );
            if (res.status !== 200) {
                setErrMsg(await res.text());
            } else {
                const data = await res.json();
                alert(t("已开始同步 {0} 张图池谱面", data.count));
            }
        } catch {
            setErrMsg("同步失败，网络错误");
        } finally {
            setIsSyncing(false);
        }
    };

    const updateMap = (index: number, newMap: TournamentMap) => {
        const newMaps = [...tournamentMaps];
        newMaps[index] = newMap;
        setTournamentMaps(newMaps);
    };

    const removeMap = (index: number) => {
        const newMaps = [...tournamentMaps];
        newMaps.splice(index, 1);
        setTournamentMaps(newMaps);
    };

    const addMap = () => {
        if (!selectedRound || !tournamentInfo) return;
        setTournamentMaps([
            ...tournamentMaps,
            {
                tournament_name: tournamentName,
                stage_name: selectedRound,
                mod: "",
                map_id: undefined,
                number: undefined,
                mode: tournamentInfo.mode,
                extra: [],
            },
        ]);
    };

    if (rounds.isLoading || maps.isLoading || meta.isLoading || managed.isLoading || currentUser?.isLoading) return <MappoolEditorSkeleton/>;
    if (!uid || managed.error || rounds.error || maps.error || meta.error) return <p role="alert">{t("加载失败，请刷新重试")}</p>;

    return (
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 pb-32 py-8">
            <div className="flex flex-col gap-2 border-b border-default-200 pb-6 dark:border-white/5">
                <div className="mb-1 flex items-center gap-3 text-sm text-default-500">
                    <ManagementBackLink tournament={tournamentName}/>
                    <span>/</span>
                    <span>{tournamentName}</span>
                </div>
                <h1 className="flex items-center gap-3 text-3xl font-black tracking-tight text-foreground">
                    <MapIcon/>
                    {t("图池管理")}
                </h1>
                <p className="text-default-500">{t("为每个比赛轮次配置地图池。草稿可在此预览，公开页面只显示已发布版本。")}</p>
            </div>

            {previewStages && previewStages.length > 0 && (
                <Card variant="secondary" className="overflow-hidden border border-primary/20 !p-0">
                    <Card.Header className="flex flex-row items-center justify-between border-b border-default-200 px-6 py-4 dark:border-white/10">
                        <div>
                            <h2 className="text-lg font-bold text-foreground">{t("已保存草稿预览")}</h2>
                            <p className="text-sm text-default-500">{t("此区域仅管理人员可见，不代表已经发布。")}</p>
                        </div>
                        <Button size="sm" variant="ghost" onPress={() => setPreviewStages(null)}>{t("关闭预览")}</Button>
                    </Card.Header>
                    <Card.Content className="!p-0">
                        <MappoolsComponents tabs={previewStages}/>
                    </Card.Content>
                </Card>
            )}

            {roundInfo.length > 0 ? (
                <div className="flex flex-col gap-6">
                    <div className="w-fit max-w-full">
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
                                const mapsForRound = tournamentMaps
                                    .map((map, index) => ({...map, originalIndex: index}))
                                    .filter((map) => map.stage_name === item.stage_name);

                                return (
                                    <Tabs.Panel key={item.stage_name} id={item.stage_name} className="pt-6">
                                        <BulkMapImport
                                            key={item.stage_name}
                                            tournamentName={tournamentName}
                                            stageName={item.stage_name}
                                            mode={tournamentInfo?.mode}
                                            maps={tournamentMaps}
                                            isDisabled={!tournamentInfo || pendingAction !== null}
                                            onImport={(maps) => {
                                                setTournamentMaps((current) => [...current, ...maps]);
                                                setErrMsg("");
                                            }}
                                        />
                                        <div className="grid grid-cols-1 justify-items-start gap-6 md:grid-cols-2 xl:grid-cols-3">
                                            {mapsForRound.map((mapWrapper) => (
                                                <MapEditCard
                                                    key={mapWrapper.originalIndex}
                                                    map={mapWrapper}
                                                    setId={mapWrapper.map_id ? coverSets?.[mapWrapper.map_id] : undefined}
                                                    loadingCover={ids !== coverIds || loadingCovers}
                                                    index={mapWrapper.originalIndex}
                                                    onChange={(newMap: TournamentMap) => updateMap(mapWrapper.originalIndex, newMap)}
                                                    onDelete={() => removeMap(mapWrapper.originalIndex)}
                                                />
                                            ))}

                                            <Button onPress={addMap} variant="secondary" className="h-[320px] w-full min-w-[320px] max-w-[420px]">
                                                <PlusIcon/>
                                                {t("添加地图")}
                                            </Button>
                                        </div>
                                    </Tabs.Panel>
                                );
                            })}
                        </Tabs>
                    </div>
                </div>
            ) : (
                <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-default-200 py-20">
                    <p className="text-default-500">{t("暂无轮次信息，请先前往“轮次管理”添加。")}</p>
                    <Button variant="primary" className="mt-4" onPress={() => router.push(`${tournamentManagementPath(tournamentName)}/round`)}>
                        {t("去添加轮次")}
                    </Button>
                </div>
            )}

            <Card variant="secondary" className="border border-default-200 bg-background/90 shadow-2xl backdrop-blur-md dark:border-white/10 dark:bg-zinc-900/90">
                <Card.Content className="flex flex-row items-center justify-between px-6 py-4">
                    <div className="text-sm font-medium text-danger animate-pulse">
                        {errMsg && <span>⚠️ {t.feedback(errMsg)}</span>}
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-3">
                        <Button size="lg" variant="outline" className="px-6 font-bold" isPending={isPreviewing} onPress={handlePreview}>
                            {isPreviewing ? t("正在加载...") : t("预览已保存草稿")}
                        </Button>
                        <Button size="lg" variant="secondary" className="px-6 font-bold" isPending={isSyncing} onPress={handleSyncTournamentMaps}>
                            {({isPending}) => (
                                <>
                                    {isPending ? t("正在同步...") : t("同步草稿谱面数据")}
                                </>
                            )}
                        </Button>
                        <DraftSaveActions
                            pendingAction={pendingAction}
                            canPublish={canPublish}
                            publishLabel={isApproved ? t("保存并发布") : t("保存并提交审核")}
                            onSave={() => handleUpdateTournament("save")}
                            onPublish={() => handleUpdateTournament("publish")}
                        />
                    </div>
                </Card.Content>
            </Card>
        </div>
    );
}

function BulkMapImport({tournamentName, stageName, mode, maps, isDisabled, onImport}: {
    tournamentName: string;
    stageName: string;
    mode?: string;
    maps: TournamentMap[];
    isDisabled: boolean;
    onImport: (maps: TournamentMap[]) => void;
}) {
    const t = useTranslations();
    const [input, setInput] = useState("");
    const [mod, setMod] = useState("NM");
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    const handleImport = () => {
        setError("");
        setMessage("");
        try {
            const result = importMappoolIds(input, mod, {
                tournament_name: tournamentName,
                stage_name: stageName,
                mode,
            }, maps);
            if (result.maps.length > 0) onImport(result.maps);
            setInput("");
            setMessage(result.maps.length > 0
                ? `已添加 ${result.maps.length} 张谱面${result.skipped ? `，跳过 ${result.skipped} 个重复 ID` : ""}。请保存草稿以保留更改。`
                : "所有 ID 均已存在于当前轮次的该 Mod 中，未添加新谱面。");
        } catch (e) {
            setError(e instanceof Error ? e.message : "导入失败，请重试");
        }
    };

    return (
        <Card variant="secondary" className="mb-6 w-full !p-0">
            <Card.Content className="flex flex-col gap-4 !p-4">
                <div>
                    <h2 className="font-bold">{t("批量导入谱面 ·")} {stageName}</h2>
                    <p className="text-sm text-default-500">{t("用空格或换行分隔 Map ID（不是 Set ID）。按输入顺序接续当前 Mod 的最大序号，导入后可逐张修改。")}</p>
                </div>
                <TextField isDisabled={isDisabled} onChange={(value) => {
                    setInput(value);
                    setError("");
                    setMessage("");
                }} value={input}>
                    <Label>{t("谱面 ID")}</Label>
                    <TextArea variant="secondary" fullWidth rows={4} placeholder={"1234567 2345678\n3456789"}/>
                </TextField>
                <div className="flex flex-wrap items-end gap-3">
                    <TextField className="w-32" isDisabled={isDisabled} value={mod} onChange={(value) => {
                        setMod(value.toUpperCase());
                        setError("");
                        setMessage("");
                    }}>
                        <Label>{t("本批 Mod")}</Label>
                        <Input variant="secondary" fullWidth placeholder="NM"/>
                    </TextField>
                    <Button variant="primary" isDisabled={isDisabled || !input.trim() || !mod.trim()} onPress={handleImport}>
                        <PlusIcon/>
                        {t("导入到当前轮次")}
                    </Button>
                </div>
                <p className="text-xs text-default-500">{t("同一轮次、同一 Mod 下的重复 ID 会自动跳过。")}</p>
                {error && <p role="alert" className="text-sm text-danger">{t.feedback(error)}</p>}
                {message && <p role="status" className="text-sm text-default-500">{t.feedback(message)}</p>}
            </Card.Content>
        </Card>
    );
}

function MapCover({mapId, setId, loading}: {mapId?: number; setId?: number; loading: boolean}) {
    const t = useTranslations();
    const [failed, setFailed] = useState(false);
    if (setId && Number.isSafeInteger(setId) && setId > 0 && !failed) {
        return (
            <NextImage
                src={`https://assets.ppy.sh/beatmaps/${setId}/covers/cover.jpg`}
                alt=""
                fill
                unoptimized
                onError={() => setFailed(true)}
                className="h-full w-full rounded-t-2xl object-cover transition-transform duration-500 group-hover:scale-110"
            />
        );
    }
    return (
        <div className="flex h-full w-full items-center justify-center rounded-t-2xl bg-default-100 text-default-400">
            {!mapId ? t("请输入 Map ID 加载封面") : loading && !failed ? t("正在加载...") : t("暂无封面")}
        </div>
    );
}

const MapEditCard = ({map, setId, loadingCover, index, onChange, onDelete}: {
    map: TournamentMap;
    setId?: number;
    loadingCover: boolean;
    index: number;
    onChange: (map: TournamentMap) => void;
    onDelete: () => void;
}) => {
    const t = useTranslations();
    return (
        <Card className="group w-full max-w-[420px] overflow-hidden rounded-2xl !p-0 !gap-0">
            <Card.Header className="relative z-0 h-32 overflow-hidden rounded-t-2xl p-0">
                <MapCover key={map.map_id} mapId={map.map_id} setId={setId} loading={loadingCover}/>

                <div className="absolute inset-0 z-10 flex flex-col justify-end bg-gradient-to-t from-black/80 to-transparent p-4">
                    <span className="text-lg font-bold text-white">
                        {map.mod || "Mod?"} {map.number || "?"}
                    </span>
                </div>

                <Button
                    isIconOnly
                    size="sm"
                    variant="danger"
                    onPress={onDelete}
                    className="absolute right-2 top-2 z-20 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100"
                >
                    <TrashIcon/>
                </Button>
            </Card.Header>

            <Card.Content className="flex flex-col gap-4 p-0">
                <div className="grid grid-cols-2 gap-3 px-4 pt-4">
                    <TextField name={`map-id-${index}`}>
                        <Label>{t("Map ID (不是Set ID)")}</Label>
                        <Input
                            variant="secondary"
                            fullWidth
                            value={map.map_id?.toString() || ""}
                            onChange={(e) => onChange({...map, map_id: Number(e.target.value)})}
                        />
                    </TextField>

                    <div className="flex gap-2">
                        <TextField name={`mod-${index}`} className="flex-1">
                            <Label>Mod</Label>
                            <Input
                                variant="secondary"
                                fullWidth
                                placeholder="NM"
                                value={map.mod}
                                onChange={(e) => onChange({...map, mod: e.target.value.toUpperCase()})}
                            />
                        </TextField>

                        <TextField name={`number-${index}`} className="flex-1">
                            <Label>No.</Label>
                            <Input
                                variant="secondary"
                                fullWidth
                                placeholder="1"
                                value={map.number?.toString() || ""}
                                onChange={(e) => onChange({...map, number: Number(e.target.value)})}
                            />
                        </TextField>
                    </div>
                </div>

                <MapTagsEditor key={`${map.mod}-${map.number}-${map.map_id}`} tags={map.extra ?? []} onChange={(extra) => onChange({...map, extra})}/>
            </Card.Content>
        </Card>
    );
};

function MapTagsEditor({tags, onChange}: {tags: string[]; onChange: (tags: string[]) => void}) {
    const t = useTranslations();
    const [draft, setDraft] = useState("");
    const [error, setError] = useState("");
    const values = tags.map(tag => tag.trim()).filter(Boolean);

    return (
        <form className="flex flex-wrap items-center gap-2 px-4 pb-4" onSubmit={(event) => {
            event.preventDefault();
            const tag = draft.trim();
            if (!tag) return;
            if (values.some(value => value.toLowerCase() === tag.toLowerCase())) {
                setError("该标签已添加");
                return;
            }
            onChange([...values, tag]);
            setDraft("");
            setError("");
        }}>
            {values.map((tag, index) => (
                <button key={index} type="button" aria-label={t("移除 {0}", tag)}
                    className="flex max-w-full items-center gap-2 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-900 hover:bg-blue-100 dark:bg-blue-400/15 dark:text-blue-200"
                    onClick={() => { onChange(values.filter((_, i) => i !== index)); setError(""); }}>
                    <span className="[overflow-wrap:anywhere]">{tag}</span><span aria-hidden="true">×</span>
                </button>
            ))}
            <Input aria-label={t("添加谱面标签")} placeholder={t("输入标签，按回车添加")} variant="secondary" className="min-w-36 flex-1"
                value={draft} onChange={(event) => { setDraft(event.target.value); setError(""); }}/>
            <Button type="submit" size="sm" variant="secondary" isDisabled={!draft.trim()}>{t("添加")}</Button>
            {error && <p role="status" className="w-full text-xs text-danger">{t.feedback(error)}</p>}
        </form>
    );
}

function validateModOrder(tournamentMaps: TournamentMap[]): boolean {
    for (let i = 0; i < tournamentMaps.length; i++) {
        for (let j = i + 1; j < tournamentMaps.length; j++) {
            const map1 = tournamentMaps[i];
            const map2 = tournamentMaps[j];

            if (
                map1.stage_name === map2.stage_name &&
                map1.mod === map2.mod &&
                map1.number === map2.number
            ) {
                return true;
            }
        }
    }

    return false;
}
