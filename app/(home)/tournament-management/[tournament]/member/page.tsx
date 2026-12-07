"use client";
import {tournamentNameFromParam} from "@/lib/tournament_routes";
import {useTranslations} from "@/components/language";

import {MemberEditorSkeleton} from "@/components/page_skeleton";
import {useEditBuffer, useManagementResource} from "@/lib/use_management_resource";
import React, {type Key, useContext, useEffect, useState} from "react";
import CurrentUserContext from "@/app/user_context";
import {
    Avatar,
    Button,
    Card,
    ComboBox,
    Description,
    EmptyState,
    Input,
    Label,
    ListBox,
    Modal,
    Tabs,
    useFilter,
    useOverlayState,
} from "@heroui/react";
import {StaffApplicationHistory, StaffApplications, StaffApplicationsSkeleton, type ReviewedStaffApplication, type StaffApplication} from "@/components/staff_applications";
import {siteConfig} from "@/config/site";
import {Player, TournamentPlayers} from "@/app/tournaments/[tournament]/participants/page";
import {ManagementBackLink} from "@/components/management_back_link";

// --- 配置 ---
const ROLES = [
    {key: "host", label: "主办"},
    {key: "player", label: "选手"},
    {key: "referee", label: "裁判"},
    {key: "streamer", label: "直播"},
    {key: "commentator", label: "解说"},
    {key: "mappooler", label: "选图"},
    {key: "custom_mapper", label: "作图"},
    {key: "graphic_designer", label: "设计"},
    {key: "scheduler", label: "时间安排"},
    {key: "map_tester", label: "测图"},
    {key: "donator", label: "赞助"},
] as const;

// --- 图标 ---
const SaveIcon = () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
         strokeLinecap="round" strokeLinejoin="round">
        <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
        <polyline points="17 21 17 13 7 13 7 21"/>
        <polyline points="7 3 7 8 15 8"/>
    </svg>);
const UserIcon = () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
         strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/>
        <circle cx="9" cy="7" r="4"/>
        <path d="M22 21v-2a4 4 0 0 0-3-3.87"/>
        <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
    </svg>);

export default function EditMemberPage(props: { params: Promise<{ tournament: string }> }) {
    const t = useTranslations();
    const params = React.use(props.params);
    const currentUser = useContext(CurrentUserContext);
    const tournamentName = tournamentNameFromParam(params.tournament);
    const roster = useManagementResource(["players", tournamentName], () => getPlayers(tournamentName));
    const applications = useManagementResource(["staff-applications", tournamentName], () => getRegistrationInfo(tournamentName));
    const {value: tournamentPlayers, update: setTournamentPlayers, finishEdit, mergeIntoEdit} = useEditBuffer<TournamentPlayers>(roster.data ?? {players: []});
    const registrationInfo = applications.error ? [] : applications.data ?? [];
    const isLoading = roster.isLoading;
    const [isSaving, setIsSaving] = useState(false);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [isRefreshingApplications, setIsRefreshingApplications] = useState(false);

    const modalState = useOverlayState();
    const [applicationTab, setApplicationTab] = useState("pending");
    const history = useManagementResource(modalState.isOpen && applicationTab === "history"
        ? ["staff-application-history", tournamentName] : null, async () => {
        const query = new URLSearchParams({tournament_name: tournamentName});
        const response = await fetch(`${siteConfig.backend_url}/api/staff-application-history?${query}`, {credentials: "include", cache: "no-store"});
        if (!response.ok) throw new Error("无法加载申请，请确认拥有赛事主办权限后重试");
        return await response.json() as ReviewedStaffApplication[];
    });
    const activeApplications = applicationTab === "history" ? history : applications;
    const players = tournamentPlayers.players || [];
    const teams = tournamentPlayers.groups;
    const applicationError = applications.error?.message;
    const [acceptedMember, setAcceptedMember] = useState("");
    const openApplications = modalState.open;

    useEffect(() => {
        if (new URLSearchParams(window.location.search).get("applications") === "1") openApplications();
    }, [openApplications]);

    const completeApplication = async (application: StaffApplication, positions?: string[]) => {
        if (!application.revision || !application.uid) throw new Error("请刷新申请后重试");
        setAcceptedMember("");
        const query = new URLSearchParams({tournament_name: tournamentName});
        if (!positions) query.set("revision", application.revision);
        const endpoint = `${siteConfig.backend_url}/api/staff-applications/${application.uid}`;
        let response: Response;
        try {
            response = positions ? await fetch(`${endpoint}/accept?${query}`, {
                method: "POST", credentials: "include", headers: {"Content-Type": "application/json"},
                body: JSON.stringify({revision: application.revision, roles: positions}),
            }) : await fetch(`${endpoint}?${query}`, {method: "DELETE", credentials: "include"});
        } catch {
            throw new Error("处理失败，请重试");
        }
        if (response.status === 409) throw new Error("申请已更新或已处理，请刷新后重新查看");
        if (response.status === 401 || response.status === 403) throw new Error("请登录具有管理权限的账号后重试");
        if (positions && response.status === 422) {
            const error = await response.json();
            throw new Error(typeof error.detail === "string" ? error.detail : "处理失败，请重试");
        }
        if (response.status !== (positions ? 200 : 204)) throw new Error("处理失败，请重试");
        if (positions) {
            const member: Player = await response.json();
            const granted = Object.fromEntries(positions.map(position => [position, true]));
            const addRoles = (current: TournamentPlayers) => ({
                ...current,
                players: current.players.some(item => item.uid === member.uid)
                    ? current.players.map(item => item.uid === member.uid ? {...item, ...granted} : item)
                    : [...current.players, member],
            });
            mergeIntoEdit(addRoles);
            await roster.mutate(current => current && addRoles(current), {revalidate: false});
            setAcceptedMember(member.name);
        }
        await applications.mutate(current => current?.filter(item => item.revision !== application.revision), {revalidate: false});
    };

    const handleRefreshStats = async () => {
        setIsRefreshing(true);
        try {
            const res = await fetch(
                `${siteConfig.backend_url}/api/refresh-members-stats?tournament_name=${encodeURIComponent(tournamentName)}`,
                {method: 'POST', credentials: 'include'}
            );
            if (res.ok) {
                const data = await res.json();
                alert(t("刷新成功：已更新 {0} / {1} 名成员资料（含昵称和游戏数据）", data.updated, data.total));
                const updated = await roster.mutate();
                if (!updated) return;
                const profilesByUid = new Map(updated.players.map(member => [member.uid, member]));
                mergeIntoEdit(current => ({
                    ...current,
                    players: current.players.map(member => {
                        const profile = profilesByUid.get(member.uid);
                        return profile ? {
                            ...member,
                            name: profile.name,
                            pp: profile.pp,
                            rank: profile.rank,
                            country: profile.country,
                            default_mode: profile.default_mode,
                        } : member;
                    }),
                }));
            } else {
                alert(await res.text());
            }
        } catch (e) {
            alert(t("刷新失败，请检查网络"));
        } finally {
            setIsRefreshing(false);
        }
    };

    const handleSave = async () => {
        setIsSaving(true);
        try {
            const res = await fetch(siteConfig.backend_url + '/api/update-members', {
                'method': 'POST',
                'body': JSON.stringify(players),
                'headers': {'Content-Type': 'application/json'},
                credentials: 'include'
            });
            if (res.status != 200) {
                alert(await res.text());
            } else {
                await roster.mutate(current => current && {...current, players}, {revalidate: true});
                finishEdit(tournamentPlayers);
                alert(t("保存成功"));
            }
        } catch (e) {
            alert(t("保存失败，请检查网络"));
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="w-full max-w-7xl mx-auto px-4 py-8 flex flex-col gap-8 pb-32">

            {/* Header: 修复文字颜色和边框 */}
            <div
                className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-default-200 dark:border-white/5 pb-6">
                <div className="flex flex-col gap-2">
                    <ManagementBackLink tournament={tournamentName}/>
                    <h1 className="text-3xl font-black tracking-tight text-foreground flex items-center gap-3">
                        <UserIcon/> {t("成员管理")}
                    </h1>
                    <p className="text-default-500 mt-1">{t("管理各职位成员权限及查看申请列表")}</p>
                </div>

                <div className="flex items-center gap-3">
                    <Button
                        variant="secondary"
                        isPending={isRefreshing}
                        onPress={handleRefreshStats}
                    >
                        {isRefreshing ? t("刷新中...") : t("刷新成员资料")}
                    </Button>
                    <Modal state={modalState}>
                        <Button variant="secondary">
                            {t("查看申请列表")}
                            {registrationInfo.length > 0 && (
                                <span className="rounded-full bg-primary/10 px-1.5 text-xs font-semibold tabular-nums text-primary">
                                    {registrationInfo.length}
                                </span>
                            )}
                        </Button>
                        <Modal.Backdrop>
                            <Modal.Container size="lg" scroll="inside">
                                <Modal.Dialog className="sm:w-[min(56rem,calc(100vw-5rem))] sm:max-w-none">
                                    {({close}) => (
                                        <>
                                            <Modal.Header>
                                                <Modal.Heading>{t("工作人员申请")}</Modal.Heading>
                                            </Modal.Header>
                                            <Modal.Body>
                                                {acceptedMember && <p role="status" className="mb-3 text-sm font-semibold text-success">{t("已将 {0} 加入对应职位", acceptedMember)}</p>}
                                                <Tabs selectedKey={applicationTab} onSelectionChange={key => setApplicationTab(String(key))}>
                                                    <Tabs.ListContainer><Tabs.List aria-label={t("工作人员申请")}>
                                                        <Tabs.Tab id="pending">{t("待处理")}<Tabs.Indicator/></Tabs.Tab>
                                                        <Tabs.Tab id="history">{t("历史申请")}<Tabs.Indicator/></Tabs.Tab>
                                                    </Tabs.List></Tabs.ListContainer>
                                                    <Tabs.Panel id="pending">
                                                        {applicationError && <p role="alert" className="mb-4 text-sm text-danger">{t.feedback(applicationError)}</p>}
                                                        {(applications.isLoading || currentUser?.isLoading) && !registrationInfo.length ? <StaffApplicationsSkeleton/> :
                                                            !applicationError && <StaffApplications applications={registrationInfo} onComplete={completeApplication}/>}
                                                    </Tabs.Panel>
                                                    <Tabs.Panel id="history">
                                                        {history.error ? <p role="alert" className="text-sm text-danger">{t.feedback(history.error.message)}</p>
                                                            : !history.data ? <StaffApplicationsSkeleton/> : <StaffApplicationHistory records={history.data}/>}
                                                    </Tabs.Panel>
                                                </Tabs>
                                            </Modal.Body>
                                            <Modal.Footer>
                                                <Button variant="secondary" isPending={activeApplications.isLoading || isRefreshingApplications} onPress={async () => {
                                                    setIsRefreshingApplications(true);
                                                    try {
                                                        await activeApplications.mutate();
                                                    }
                                                    finally {setIsRefreshingApplications(false);}
                                                }}>{t("刷新申请")}</Button>
                                                <Button variant="ghost" className="text-danger" onPress={close}>{t("关闭")}</Button>
                                            </Modal.Footer>
                                        </>
                                    )}
                                </Modal.Dialog>
                            </Modal.Container>
                        </Modal.Backdrop>
                    </Modal>
                </div>
            </div>

            {roster.error && <p role="alert">{t("加载失败，请刷新重试")}</p>}
            {(isLoading || currentUser?.isLoading) && <MemberEditorSkeleton/>}

            {!isLoading && !roster.error && roster.data && <>
            {/* Main Content: Role Management Tabs */}
            <div className="flex flex-col gap-4">
                <Tabs>
                    <Tabs.ListContainer className="sticky top-4 z-40 max-w-full overflow-x-auto rounded-2xl border border-default-200 bg-background/95 p-2 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-zinc-900/90">
                        <Tabs.List aria-label="Role Management" className="w-max min-w-full">
                            {ROLES.map((role) => (
                                <Tabs.Tab key={role.key} id={role.key} className="whitespace-nowrap">
                                    {t(role.label)}
                                    <Tabs.Indicator />
                                </Tabs.Tab>
                            ))}
                        </Tabs.List>
                    </Tabs.ListContainer>
                    {ROLES.map((role) => (
                        <Tabs.Panel key={role.key} id={role.key} className="pt-6">
                            <Card className="border border-default-200 shadow-sm dark:border-white/5">
                                <Card.Content className="p-6 sm:p-8">
                                    <RoleManagementSection
                                        roleKey={role.key as keyof Player}
                                        roleLabel={role.label}
                                        players={players}
                                        teams={teams}
                                        setTournamentPlayers={setTournamentPlayers}
                                        currentUid={currentUser?.currentUser?.uid}
                                        tournamentName={tournamentName}
                                    />
                                </Card.Content>
                            </Card>
                        </Tabs.Panel>
                    ))}
                </Tabs>
            </div>

            {/* Footer */}
            <Card
                className="border border-default-200 dark:border-white/10 bg-background/90 dark:bg-zinc-900/90 backdrop-blur-md shadow-2xl">
                <Card.Content className="flex flex-row items-center justify-between px-6 py-4">
                    <div className="text-default-500 text-sm">
                        {t("* 修改后请务必点击保存")}
                    </div>
                    <Button
                        size="lg"
                        variant="primary"
                        className="px-8 font-bold"
                        isPending={isSaving}
                        onPress={handleSave}
                    >
                        <span className="flex items-center gap-2">
                            {!isSaving && <SaveIcon/>}
                            <span>{isSaving ? t("正在保存...") : t("保存所有更改")}</span>
                        </span>
                    </Button>
                </Card.Content>
            </Card>
            </>}
        </div>
    );
}

// --- 子组件：单个职位管理区块 ---
const RoleManagementSection = ({
                                   roleKey,
                                   roleLabel,
                                   players,
                                   teams,
                                   setTournamentPlayers,
                                   currentUid,
                                   tournamentName
                               }: any) => {
    const t = useTranslations();

    const removeMember = (index: number) => {
        const member = players[index];
        if (roleKey === 'host' && member.uid === currentUid) {
            alert(t("无法移除自己的主办权限"));
            return;
        }
        const updatedMembers = [...players];
        updatedMembers[index][roleKey] = false;
        setTournamentPlayers({players: updatedMembers, groups: teams});
    };

    const currentMembers = players.map((p: any, i: number) => ({
        ...p,
        originalIndex: i
    })).filter((p: any) => p[roleKey]);

    return (
        <div className="flex flex-col gap-8">
            <div
                className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 pb-6 border-b border-default-100 dark:border-white/5">
                <div>
                    {/* 修复：文字颜色改为 text-foreground (自动黑白) */}
                    <h2 className="text-2xl font-bold text-foreground flex items-center gap-2">
                        {t(roleLabel)}
                                <span className="text-default-400 text-lg font-normal">({currentMembers.length})</span>
                    </h2>
                    <p className="text-default-400 text-sm mt-1">{t("管理拥有此职位的用户，或添加新成员。")}</p>
                </div>

                <AddMember
                    members={players}
                    teams={teams}
                    setMembers={setTournamentPlayers}
                    tournamentName={tournamentName}
                    position={roleKey}
                />
            </div>

            <div className="flex flex-wrap gap-4 min-h-[100px]">
                {currentMembers.length > 0 ? (
                    currentMembers.map((member: any) => (
                        <div
                            key={member.uid}
                            className="flex h-14 items-center gap-3 rounded-xl border border-default-200 bg-default-50 px-3 py-1.5 transition-colors hover:bg-default-100 dark:border-white/10 dark:bg-black/40 dark:hover:bg-zinc-800"
                        >
                            <Avatar className="h-10 w-10 border-2 border-white/50 dark:border-white/10">
                                <Avatar.Image src={`https://a.ppy.sh/${member.uid}`}/>
                                <Avatar.Fallback>{member.name?.[0] ?? "?"}</Avatar.Fallback>
                            </Avatar>
                            <div className="flex flex-col justify-center">
                                <span className="leading-none">{member.name}</span>
                                <span className="mt-0.5 text-[10px] font-mono leading-tight text-default-400">#{member.uid}</span>
                            </div>
                            <Button
                                isIconOnly
                                size="sm"
                                variant="ghost"
                                className="ml-1 text-default-400 hover:text-danger"
                                onPress={() => removeMember(member.originalIndex)}
                            >
                                ×
                            </Button>
                        </div>
                    ))
                ) : (
                    // 修复：空状态边框和颜色
                    <div
                        className="w-full flex flex-col items-center justify-center py-12 text-default-400 border-2 border-dashed border-default-200 dark:border-white/5 rounded-xl bg-default-50 dark:bg-white/5">
                        <span className="text-4xl mb-2 opacity-50">∅</span>
                        <span>{t("暂无")} {t(roleLabel.split(' ')[0])}</span>
                    </div>
                )}
            </div>
        </div>
    );
};

// --- 子组件：添加成员 ---
const AddMember = ({members, setMembers, tournamentName, position}: {
    members: Player[];
    teams?: TournamentPlayers["groups"];
    setMembers: React.Dispatch<React.SetStateAction<TournamentPlayers>>;
    tournamentName: string;
    position: typeof ROLES[number]["key"];
}) => {
    const t = useTranslations();
    const [fieldState, setFieldState] = useState<{ selectedKey: string | null, inputValue: string }>({
        selectedKey: null,
        inputValue: "",
    });
    const [isAdding, setIsAdding] = useState(false);
    let {contains} = useFilter({sensitivity: 'base'});
    const filteredMembers = members.filter((item: Player) => contains(`${item.uid} ${item.name}`, fieldState.inputValue));

    const onInputChange = (value: string) => {
        setFieldState((prev: any) => ({
            inputValue: value,
            selectedKey: value === prev.selectedKey ? prev.selectedKey : null,
        }));
    };

    const onSelectionChange = (key: Key | null) => {
        if (!key) {
            setFieldState((prev) => ({...prev, selectedKey: null}));
            return;
        }

        const nextKey = String(key);
        const selectedMember = members.find((member: Player) => member.uid.toString() === nextKey);
        setFieldState((prev) => ({
            ...prev,
            inputValue: selectedMember ? `${selectedMember.uid}` : nextKey,
            selectedKey: nextKey,
        }));
    };

    const handleAddMember = async () => {
        const query = (fieldState.selectedKey ?? fieldState.inputValue).trim();
        if (!query) {
            alert(t("请输入 UID 或用户名"));
            return;
        }

        const assignRole = (uid: number, profile?: Player) => {
            const existing = members.find(member => member.uid === uid);
            if (existing?.[position]) {
                const label = ROLES.find(role => role.key === position)?.label;
                alert(t("该用户（{0}，UID {1}）已经是{2}", existing.name, uid, t(label)));
                return;
            }
            setMembers(current => ({
                ...current,
                players: current.players.some(member => member.uid === uid)
                    ? current.players.map(member => member.uid === uid ? {...member, [position]: true} : member)
                    : profile ? [...current.players, profile] : current.players,
            }));
            setFieldState({selectedKey: null, inputValue: ""});
        };

        const existing = members.find(member => String(member.uid) === query || member.name.toLowerCase() === query.toLowerCase());
        if (existing) {
            assignRole(existing.uid);
            return;
        }
        setIsAdding(true);
        try {
            const res = await fetch(`${siteConfig.backend_url}/api/user?uid=${encodeURIComponent(query)}&tournament_name=${encodeURIComponent(tournamentName)}`);
            if (!res.ok) {
                alert(t("用户不存在或查询失败，请检查 UID 或用户名"));
                return;
            }
            const data = await res.json();
            if (!Number.isSafeInteger(data.id) || data.id <= 0 || typeof data.username !== "string") {
                throw new Error("用户资料无效");
            }

            const newMember: Player = {
                uid: data.id,
                name: data.username,
                tournament_name: tournamentName,
                host: false,
                player: false,
                referee: false,
                streamer: false,
                commentator: false,
                mappooler: false,
                custom_mapper: false,
                graphic_designer: false,
                scheduler: false,
                map_tester: false,
                donator: false,
                [position]: true,
                pp: data.statistics?.pp ?? 0,
                rank: data.statistics?.global_rank ?? 0,
                country: data.country_code,
            };
            assignRole(data.id, newMember);
        } catch (e) {
            alert(t("添加失败：用户不存在或网络错误"));
        } finally {
            setIsAdding(false);
        }
    };

    return (
        <div
            className="flex gap-2 w-full md:w-auto items-center bg-default-100 dark:bg-zinc-900/50 p-1.5 rounded-lg border border-default-200 dark:border-white/5">
            <ComboBox
                aria-label={t("成员搜索框")}
                allowsCustomValue
                allowsEmptyCollection
                className="w-full md:w-72"
                defaultFilter={() => true}
                inputValue={fieldState.inputValue}
                onInputChange={onInputChange}
                selectedKey={fieldState.selectedKey}
                onSelectionChange={onSelectionChange}
                variant="secondary"
            >
                <Label>{t("添加成员")}</Label>
                <ComboBox.InputGroup>
                    <Input name="member-search" placeholder={t("输入成员 UID 或用户名")} />
                    <ComboBox.Trigger />
                </ComboBox.InputGroup>
                <ComboBox.Popover>
                    <ListBox renderEmptyState={() => (
                        <EmptyState>{t("没有匹配成员，可点击“添加”查询此 UID 或用户名")}</EmptyState>
                    )}>
                        {filteredMembers.map((member: Player) => (
                            <ListBox.Item key={member.uid} id={member.uid.toString()} textValue={member.uid.toString()}>
                                <Avatar size="sm">
                                    <Avatar.Image src={`https://a.ppy.sh/${member.uid}`}/>
                                    <Avatar.Fallback>{member.name?.[0] ?? "?"}</Avatar.Fallback>
                                </Avatar>
                                <div className="flex flex-col">
                                    <Label>{member.name}</Label>
                                    <Description>#{member.uid}</Description>
                                </div>
                                <ListBox.ItemIndicator />
                            </ListBox.Item>
                        ))}
                    </ListBox>
                </ComboBox.Popover>
            </ComboBox>
            <Button
                size="sm"
                variant="primary"
                onPress={handleAddMember}
                isPending={isAdding}
                className="font-bold px-6"
            >
                {t("添加")}
            </Button>
        </div>
    )
}

async function getRegistrationInfo(tournament_name: string): Promise<StaffApplication[]> {
    const res = await fetch(siteConfig.backend_url + `/api/get-registration-info?tournament_name=${encodeURIComponent(tournament_name)}`, {credentials: "include", cache: "no-store"});
    if (!res.ok) throw new Error("无法加载申请，请确认拥有赛事主办权限后重试");
    return await res.json();
}

async function getPlayers(tournament_name: string): Promise<TournamentPlayers> {
    const res = await fetch(siteConfig.backend_url + '/api/players?tournament_name=' + encodeURIComponent(tournament_name), {cache: "no-store"});
    if (!res.ok) throw new Error("加载数据失败");
    return await res.json();
}
