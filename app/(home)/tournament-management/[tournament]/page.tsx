"use client";
import {tournamentNameFromParam, tournamentManagementPath} from "@/lib/tournament_routes";
import {useTranslations} from "@/components/language";
import {DashboardSkeleton} from "@/components/page_skeleton";
import React, {useContext, useEffect, useState} from "react";
import CurrentUserContext from "@/app/user_context";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {TournamentPlayers} from "@/app/tournaments/[tournament]/participants/page";
import {Button, Card, Chip} from "@heroui/react";
import {siteConfig} from "@/config/site";
import {
    ADMIN_ROLE,
    canConfigureTournamentBracket,
    getAdminTournamentManagementInfo,
    getTournamentManagementInfo,
    isAdminUser,
} from "@/lib/tournament_management";
import {
    DraftSection,
    DraftStatus,
    getDraftStatus,
    PublishDraftOptions,
    publishTournamentDraft,
} from "@/lib/tournament_drafts";

const draftSectionLabels: Record<DraftSection, string> = {
    meta: "赛事信息",
    rounds: "轮次",
    mappool: "图池",
    schedule: "赛程",
};

// --- 图标 (无需修改) ---
const MetaIcon = () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
         strokeLinecap="round" strokeLinejoin="round">
        <path
            d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.1a2 2 0 0 1-1-1.72v-.51a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/>
        <circle cx="12" cy="12" r="3"/>
    </svg>);
const MemberIcon = () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
         strokeLinecap="round" strokeLinejoin="round">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
        <circle cx="9" cy="7" r="4"/>
        <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
        <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
    </svg>);
const DataIcon = () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
         strokeLinecap="round" strokeLinejoin="round">
        <line x1="18" y1="20" x2="18" y2="10"/>
        <line x1="12" y1="20" x2="12" y2="4"/>
        <line x1="6" y1="20" x2="6" y2="14"/>
    </svg>);
const TeamIcon = () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
         strokeLinecap="round" strokeLinejoin="round">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
        <circle cx="9" cy="7" r="4"/>
        <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
        <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
    </svg>);
const MapIcon = () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
         strokeLinecap="round" strokeLinejoin="round">
        <polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/>
        <line x1="8" y1="2" x2="8" y2="18"/>
        <line x1="16" y1="6" x2="16" y2="22"/>
    </svg>);
const ScheduleIcon = () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
         strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
        <line x1="16" y1="2" x2="16" y2="6"/>
        <line x1="8" y1="2" x2="8" y2="6"/>
        <line x1="3" y1="10" x2="21" y2="10"/>
    </svg>);

export default function ManagementHomePage(props: { params: Promise<{ tournament: string }> }) {
    const t = useTranslations();
    const currentUser = useContext(CurrentUserContext);
    const [myRoles, setMyRoles] = useState<string[]>([]);
    const [tournamentPlayers, setTournamentPlayers] = useState<TournamentPlayers>({groups: undefined, players: []});
    const [draftStatus, setDraftStatus] = useState<DraftStatus | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [publishingTarget, setPublishingTarget] = useState<string | null>(null);
    const [publishError, setPublishError] = useState("");
    const router = useRouter();

    const params = React.use(props.params);
    const tournament_abbr = tournamentNameFromParam(params.tournament);

    const link_prefix = tournamentManagementPath(tournament_abbr);

    useEffect(() => {
        const fetchData = async () => {
            if (currentUser?.isLoading) return;
            if (currentUser?.currentUser?.uid) {
                try {
                    // 1. 先获取所有管理权限信息 (包含简称和全称的对应关系)
                    const isAdmin = isAdminUser(currentUser.currentUser.uid);
                    const manageData = isAdmin
                        ? await getAdminTournamentManagementInfo()
                        : await getTournamentManagementInfo(currentUser.currentUser.uid);

                    // 2. 在本地查找当前比赛 (通过 URL 参数的简称匹配)
                    const currentTournament = manageData.find(
                        info => info.abbreviation === tournament_abbr
                    );

                    if (currentTournament) {
                        // 找到比赛了，设置权限
                        setMyRoles(currentTournament.roles || []);

                        // 3. 后端比赛管理接口使用 abbreviation 作为 tournament_name 参数
                        try {
                            const [playersData, currentDraftStatus] = await Promise.all([
                                getPlayers(currentTournament.abbreviation, 120),
                                (currentTournament.roles ?? []).some((role) => [ADMIN_ROLE, "主办", "选图", "时间安排"].includes(role))
                                    ? getDraftStatus(currentTournament.abbreviation)
                                    : Promise.resolve(null),
                            ]);
                            setTournamentPlayers(playersData);
                            setDraftStatus(currentDraftStatus);
                        } catch (err) {
                            console.error("Failed to load tournament dashboard status:", err);
                        }
                    } else {
                        console.warn("未找到匹配的比赛权限:", tournament_abbr);
                        setMyRoles([]);
                    }
                } catch (e) {
                    console.error("Failed to load dashboard data", e);
                } finally {
                    setIsLoading(false);
                }
            } else if (currentUser?.currentUser === null) {
                setIsLoading(false);
            }
        };
        fetchData();
    }, [currentUser, tournament_abbr]);

    const hasAdminAccess = myRoles.includes(ADMIN_ROLE);
    const canPublish = hasAdminAccess || myRoles.includes('主办');

    const handlePublish = async (options?: PublishDraftOptions, target = "all") => {
        setPublishError("");
        setPublishingTarget(target);
        try {
            const result = await publishTournamentDraft(tournament_abbr, options);
            alert(result.message);
            if (result.new_abbr !== tournament_abbr) {
                router.replace(tournamentManagementPath(result.new_abbr));
                return;
            }
            setDraftStatus(await getDraftStatus(tournament_abbr));
            router.refresh();
        } catch (error) {
            setPublishError(error instanceof Error ? error.message : "发布失败，请稍后重试");
        } finally {
            setPublishingTarget(null);
        }
    };

    // 定义菜单配置
    const menuItems: MenuItem[] = [
        {
            title: "赛事信息",
            guide: "核对报名时间、参赛条件和详细规则。审核驳回后，也在这里修改资料。",
            desc: "修改比赛基本设置、规则与简介",
            href: `${link_prefix}/meta`,
            icon: <MetaIcon/>,
            allowed: hasAdminAccess || myRoles.includes('主办')
        },
        {
            title: "成员管理",
            guide: "处理工作人员申请，给选图、裁判和赛程负责人分配角色。",
            desc: "管理 Staff 权限与名单",
            href: `${link_prefix}/member`,
            icon: <MemberIcon/>,
            allowed: hasAdminAccess || myRoles.includes('主办')
        },
        {
            title: "图池管理",
            guide: "选择轮次，添加该轮使用的谱面并保存草稿。",
            desc: "添加、修改比赛用图",
            href: `${link_prefix}/mappool`,
            icon: <MapIcon/>,
            allowed: hasAdminAccess || myRoles.includes('主办') || myRoles.includes('选图')
        },
        {
            title: "赛程管理",
            guide: "在同一份赛程中设置轮次、生成淘汰赛对阵或手动添加比赛，再安排时间和人员。",
            desc: "管理轮次、淘汰赛对阵和比赛时间",
            href: `${link_prefix}/scheduler`,
            icon: <ScheduleIcon/>,
            allowed: hasAdminAccess || myRoles.includes('主办') || myRoles.includes('时间安排')
        },
        {
            title: "数据统计",
            desc: "进行比赛数据分析",
            href: `${link_prefix}/statistics`,
            icon: <DataIcon/>,
            allowed: hasAdminAccess || myRoles.includes('主办')
        },
        {
            title: "比赛端配置",
            guide: "需要使用比赛端时，在这里设置队伍简称、各轮 BO 和 Ban，并导出配置。",
            desc: "设置参赛简称、各轮 BO 和 Ban，导出比赛端文件",
            href: `${link_prefix}/bracket`,
            icon: <MetaIcon/>,
            allowed: canConfigureTournamentBracket(myRoles),
        },
        {
            title: "队伍管理",
            desc: "管理参赛队伍信息",
            href: `${link_prefix}/team`,
            icon: <TeamIcon/>,
            allowed: hasAdminAccess || myRoles.includes('主办'),
            disabled: !tournamentPlayers.groups, // 团队赛才可用
            disabledReason: "仅团队赛可用"
        },
    ];

    const guideItems = menuItems.filter(item => item.allowed && !item.disabled && item.guide);

    if (isLoading || currentUser?.isLoading) {
        return <DashboardSkeleton/>;
    }

    return (
        <div className="w-full max-w-7xl mx-auto px-4 py-8 flex flex-col gap-8">
            {/* Header: 修复文字颜色 */}
            <div className="flex flex-col gap-2">
                {/* 修复：text-white -> text-foreground */}
                <h1 className="text-3xl font-black tracking-tight text-foreground">
                    {t("管理控制台")}
                </h1>
                <div className="flex items-center gap-3 text-default-500">
                    {/* 修复：text-foreground */}
                    <span>{t("当前赛事:")} <span className="text-foreground font-bold">{tournament_abbr}</span></span>
                    {myRoles.map(role => (
                        <Chip key={role} size="sm" color="accent" variant="soft">{t(role)}</Chip>
                    ))}
                </div>
            </div>

            {guideItems.length > 0 && (
                <details open={canPublish && ["draft", "pending", "rejected"].includes(draftStatus?.tournament_status ?? "")}
                    className="rounded-2xl border border-default-200 bg-surface dark:border-white/10">
                    <summary className="cursor-pointer rounded-2xl px-5 py-4 font-bold focus-visible:outline-primary">{t("办赛入门指南")}</summary>
                    <div className="px-5 pb-5">
                        {draftStatus?.tournament_status === "pending" && <p className="mb-4 text-sm text-default-600">{t("比赛已提交审核。等待期间可以先配置轮次、准备图池和赛程。")}</p>}
                        <ol className="grid list-decimal gap-x-10 gap-y-4 pl-5 text-sm marker:font-bold marker:text-default-500 md:grid-cols-2">
                            {guideItems.map(item => <li key={item.href} className="pl-1">
                                <Link className="font-bold text-primary hover:underline" href={item.href}>{t(item.title)}</Link>
                                <p className="mt-1 leading-5 text-default-600">{t(item.guide!)}</p>
                            </li>)}
                            {canPublish && draftStatus && <li className="pl-1">
                                <a href="#draft-actions" className="font-bold text-primary hover:underline">{t("审核与发布")}</a>
                                <p className="mt-1 leading-5 text-default-600">{t("回到控制台核对草稿。比赛首次公开需经管理员审核；已通过审核的比赛可按轮次发布更新。")}</p>
                            </li>}
                        </ol>
                    </div>
                </details>
            )}

            {draftStatus && (
                <Card id="draft-actions" variant="secondary" className="scroll-mt-24 border border-primary/20 bg-primary/[0.04]">
                    <Card.Content className="flex flex-col gap-4 px-6 py-5 md:flex-row md:items-center md:justify-between">
                        <div className="flex flex-col gap-1">
                            <h2 className="font-bold text-foreground">
                                {draftStatus.has_changes ? t("有尚未发布的草稿更改") : t("当前没有待发布更改")}
                            </h2>
                            <p className="text-sm text-default-500">
                                {draftStatus.has_changes
                                    ? t("已保存：{0}", draftStatus.changed_sections.map(section => t(draftSectionLabels[section])).join("、"))
                                    : t("各管理页保存的内容会先进入草稿，不会立即影响公开页面。")}
                            </p>
                            {!canPublish && draftStatus.has_changes && (
                                <p className="text-xs text-default-500">{t("草稿需由赛事主办统一发布。")}</p>
                            )}
                            {canPublish && draftStatus.has_changes && (
                                <div className="mt-3 flex flex-wrap gap-2">
                                    {draftStatus.changed_sections.map(section => (
                                        <Button
                                            key={section}
                                            size="sm"
                                            variant="outline"
                                            isDisabled={publishingTarget !== null && publishingTarget !== section}
                                            isPending={publishingTarget === section}
                                            onPress={() => handlePublish({sections: [section]}, section)}
                                        >
                                            {draftStatus.tournament_status === "approved"
                                                ? t("单独发布{0}", t(draftSectionLabels[section]))
                                                : t("单独提交{0}", t(draftSectionLabels[section]))}
                                        </Button>
                                    ))}
                                </div>
                            )}
                            {canPublish && (draftStatus.changed_stages ?? []).length > 0 && (
                                <div className="mt-3 flex flex-col gap-2">
                                    <p className="text-xs font-semibold text-default-600">{t("按轮次发布整套内容")}</p>
                                    <div className="flex flex-wrap gap-2">
                                        {(draftStatus.changed_stages ?? []).map(stage => {
                                            const target = `stage:${stage.stage_name}`;
                                            const changedLabels = stage.sections
                                                .map(section => t(draftSectionLabels[section]))
                                                .join("、");
                                            return (
                                                <Button
                                                    key={stage.stage_name}
                                                    size="sm"
                                                    variant="outline"
                                                    aria-label={t("{0}，包含：{1}", stage.stage_name, changedLabels)}
                                                    isDisabled={publishingTarget !== null && publishingTarget !== target}
                                                    isPending={publishingTarget === target}
                                                    onPress={() => handlePublish(
                                                        {stage_name: stage.stage_name},
                                                        target,
                                                    )}
                                                >
                                                    {draftStatus.tournament_status === "approved"
                                                        ? t("发布 {0} 整套内容", stage.stage_name)
                                                        : t("提交 {0} 整套内容", stage.stage_name)}
                                                </Button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                            {publishError && <p className="text-sm text-danger">{t.feedback(publishError)}</p>}
                        </div>
                        {canPublish && (
                            <Button
                                variant="primary"
                                className="shrink-0 font-bold"
                                isDisabled={!draftStatus.has_changes || (publishingTarget !== null && publishingTarget !== "all")}
                                isPending={publishingTarget === "all"}
                                onPress={() => handlePublish()}
                            >
                                {draftStatus.tournament_status === "approved" ? t("发布全部更改") : t("提交审核")}
                            </Button>
                        )}
                    </Card.Content>
                </Card>
            )}

            {/* Dashboard Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {menuItems.map((item, index) => {
                    if (!item.allowed) return null;

                    return (
                        <DashboardCard
                            key={index}
                            item={item}
                        />
                    );
                })}
            </div>
        </div>
    );
}

// --- 子组件：仪表盘卡片 ---
const DashboardCard = ({item}: { item: MenuItem }) => {
    const t = useTranslations();

    const card = (
        <Card
            variant="secondary"
            // 修复：
            // 1. bg-zinc-900 -> bg-surface (白) dark:bg-zinc-900
            // 2. border-white/5 -> border-default-200 dark:border-white/5
            // 3. hover:bg-zinc-800 -> hover:bg-default-100 dark:hover:bg-zinc-800
            className={`
                h-full min-h-[140px] border border-default-200 dark:border-white/5 bg-surface dark:bg-zinc-900 transition-all duration-300 group
                ${item.disabled
                ? "opacity-50 cursor-not-allowed grayscale"
                : "cursor-pointer hover:bg-default-100 dark:hover:bg-zinc-800 hover:border-primary/50 hover:-translate-y-1 hover:shadow-lg"
            }
            `}
        >
            <Card.Content className="p-6 flex flex-col justify-between gap-4">
                <div className="flex justify-between items-start">
                    {/* 修复：图标背景色 bg-default-100 (浅灰) 适合亮暗模式 */}
                    <div
                        className={`rounded-xl border p-3 text-2xl shadow-sm transition-colors ${item.disabled ? 'border-zinc-200 bg-zinc-100 text-default-400 dark:border-white/10 dark:bg-white/[0.06]' : 'border-primary/15 bg-primary/10 text-primary group-hover:bg-primary group-hover:text-white dark:border-white/10 dark:bg-white/[0.08]'}`}>
                        {item.icon}
                    </div>
                    {item.disabled && (
                        <Chip size="sm" variant="soft" color="default">{t(item.disabledReason)}</Chip>
                    )}
                </div>

                <div>
                    {/* 修复：text-foreground */}
                    <h3 className="text-lg font-bold text-foreground group-hover:text-primary transition-colors">
                        {t(item.title)}
                    </h3>
                    <p className="text-xs text-default-500 mt-1 line-clamp-2">
                        {t(item.desc)}
                    </p>
                </div>
            </Card.Content>
        </Card>
    );

    if (item.disabled) return card;

    return (
        <Link href={item.href} className="block h-full no-underline">
            {card}
        </Link>
    );
}

// --- 子组件：加载骨架 ---
// --- 数据获取 ---
async function getPlayers(tournament_name: string, revalidate_time: number = 0): Promise<TournamentPlayers> {
    const res = await fetch(siteConfig.backend_url + '/api/players?tournament_name=' + encodeURIComponent(tournament_name),
        {next: {revalidate: revalidate_time}})
    return await res.json()
}

interface MenuItem {
    guide?: string;
    title: string;
    desc: string;
    href: string;
    icon: React.ReactNode;
    allowed: boolean;
    disabled?: boolean;
    disabledReason?: string;
}
