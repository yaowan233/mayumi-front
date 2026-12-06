"use client";

import {useTranslations} from "@/components/language";
import {TournamentTime} from "@/components/tournament_time";

import {useCallback, useContext, useEffect, useRef, useState} from "react";
import CurrentUserContext from "@/app/user_context";
import {siteConfig} from "@/config/site";
import {Player, Team, TournamentPlayers} from "@/app/tournaments/[tournament]/participants/page";
import {normalizeTournamentThemeColor} from "@/components/tournament_theme";
import {TournamentFallback} from "@/components/tournament_pic";
import {ImageUploadField} from "@/components/image_upload_field";
import {getRegistrationState} from "@/lib/tournament_timing";
import {useCurrentTime} from "@/lib/use_current_time";
import NextImage from "next/image";
import {
    Alert,
    Avatar,
    Button,
    Card,
    Checkbox,
    CheckboxGroup,
    Chip,
    FieldError,
    Input,
    Label,
    Modal,
    Radio,
    RadioGroup,
    Separator,
    TextArea,
    TextField,
    Tooltip,
} from "@heroui/react";

const colorClass: Record<string, string> = {
    primary: "bg-primary/15 text-primary",
    secondary: "bg-primary/15 text-primary",
    success: "bg-emerald-500/15 text-emerald-300",
    danger: "bg-red-500/15 text-red-300",
    warning: "bg-amber-500/15 text-amber-300",
    default: "bg-zinc-100 text-zinc-700 dark:bg-white/10 dark:text-zinc-200",
};

const useDisclosure = () => {
    const [isOpen, setIsOpen] = useState(false);
    return {
        isOpen,
        onOpen: () => setIsOpen(true),
        onClose: () => setIsOpen(false),
        onOpenChange: (open?: boolean) => setIsOpen((value) => typeof open === "boolean" ? open : !value),
    };
};

const alertToneClass: Record<string, string> = {
    warning: "border-l-amber-400 bg-amber-50/80 text-amber-800 dark:bg-amber-400/[0.08] dark:text-amber-100",
    danger: "border-l-red-400 bg-red-50/80 text-red-800 dark:bg-red-400/[0.08] dark:text-red-100",
    success: "border-l-emerald-400 bg-emerald-50/80 text-emerald-800 dark:bg-emerald-400/[0.08] dark:text-emerald-100",
    accent: "border-l-primary bg-primary/10 text-primary dark:bg-primary/[0.10] dark:text-primary-foreground",
    default: "border-l-zinc-300 bg-zinc-100/80 text-zinc-700 dark:border-l-zinc-500 dark:bg-white/[0.06] dark:text-zinc-200",
};


const CalendarIcon = () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
         strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
        <line x1="16" y1="2" x2="16" y2="6"></line>
        <line x1="8" y1="2" x2="8" y2="6"></line>
        <line x1="3" y1="10" x2="21" y2="10"></line>
    </svg>
);
const LinkIcon = () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
         strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path>
        <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>
    </svg>
);

const statusColorMap: Record<string, "warning" | "success" | "danger" | "default"> = {
    pending: "warning",
    approved: "success",
    rejected: "danger",
    draft: "default",
    hidden: "default",
};

const statusLabelMap: Record<string, string> = {
    pending: "待审核",
    approved: "已发布",
    rejected: "审核被驳回",
    draft: "草稿",
    hidden: "已隐藏",
};

const SectionEmpty = ({ text }: { text: string }) => {
    const t = useTranslations();
    return (
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-dashed border-zinc-300 bg-zinc-50/60 px-4 py-3 text-sm font-medium text-zinc-400 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-500">
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
                <circle cx="10" cy="10" r="8" />
                <path d="M10 6v4M10 14h.01" strokeLinecap="round" />
            </svg>
            {t(text)}
        </div>
    );
};

const RegistrationCountdown = ({ deadline, now }: { deadline: string; now: number }) => {
    const t = useTranslations();
    const remaining = calcRemaining(deadline, now);

    if (remaining === null) return null;
    if (remaining.expired) {
        return (
            <div className="flex items-center gap-2 rounded-lg border-l-[3px] border-l-red-400 bg-red-50/80 px-4 py-3 text-sm font-bold text-red-700 dark:bg-red-400/[0.08] dark:text-red-200">
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <path d="M12 6v6l4 2" />
                </svg>
                {t("报名已截止")}
            </div>
        );
    }

    const units = [
        { value: remaining.days, label: "天" },
        { value: remaining.hours, label: "时" },
        { value: remaining.minutes, label: "分" },
        { value: remaining.seconds, label: "秒" },
    ];

    const isUrgent = remaining.days === 0 && remaining.hours < 12;

    return (
        <div className={`flex w-full max-w-full flex-col gap-2 overflow-hidden rounded-lg border-l-[3px] px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4 ${
            isUrgent
                ? "border-l-red-400 bg-red-50/80 dark:bg-red-400/[0.08]"
                : "border-l-primary bg-primary/10 dark:bg-primary/[0.10]"
        }`}>
            <div className={`flex items-center gap-2 text-sm font-bold ${isUrgent ? "text-red-700 dark:text-red-200" : "text-primary"}`}>
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <path d="M12 6v6l4 2" />
                </svg>
                {isUrgent ? t("报名即将截止") : t("距报名截止还有")}
            </div>
            <div className="grid w-full min-w-0 grid-cols-4 gap-1.5 sm:flex sm:w-auto sm:items-center sm:gap-1.5">
                {units.map((u, i) => (
                    <span key={u.label} className="flex min-w-0 items-center justify-center gap-1 sm:gap-1.5">
                        <span className={`inline-flex h-8 min-w-0 flex-1 items-center justify-center rounded-md px-1 font-mono text-sm font-black tabular-nums sm:h-9 sm:min-w-8 sm:flex-none sm:px-2 sm:text-lg ${
                            isUrgent
                                ? "bg-red-500/15 text-red-700 dark:bg-red-500/20 dark:text-red-200"
                                : "bg-primary/15 text-primary dark:bg-primary/20"
                        }`}>
                            {String(u.value).padStart(2, "0")}
                        </span>
                        <span className="shrink-0 text-xs font-bold text-zinc-500 dark:text-zinc-400">{t(u.label)}</span>
                        {i < units.length - 1 && <span className="hidden text-zinc-300 dark:text-white/20 sm:inline">:</span>}
                    </span>
                ))}
            </div>
        </div>
    );
};

function calcRemaining(deadline: string, now: number) {
    const target = new Date(deadline).getTime();
    if (isNaN(target)) return null;
    const diff = target - now;
    if (diff <= 0) return { expired: true };
    const days = Math.floor(diff / 86400000);
    const hours = Math.floor((diff % 86400000) / 3600000);
    const minutes = Math.floor((diff % 3600000) / 60000);
    const seconds = Math.floor((diff % 60000) / 1000);
    return { expired: false, days, hours, minutes, seconds };
}

const formatRank = (rank: number | string) => {
    if (typeof rank === "number") {
        return `#${rank.toLocaleString("en-US")}`;
    }
    return `#${rank}`;
};

const RankLimitCard = ({
    rankMin,
    rankMax,
    userRank,
    mode,
}: {
    rankMin?: number;
    rankMax?: number;
    userRank: number;
    mode: string;
}) => {
    const t = useTranslations();
    if (!rankMin && !rankMax) return null;

    const hasMin = !!rankMin;
    const hasMax = !!rankMax;
    const hasUserRank = userRank > 0;

    const min = rankMin ?? 1;
    const max = rankMax ?? 999999;
    const isInRange = hasUserRank && userRank >= min && userRank <= max;

    const modeIcon = (mode || "").toLowerCase();
    const modeIconClass = `fa-extra fa-extra-mode-${modeIcon}`;

    const showBar = hasMin && hasMax && hasUserRank;
    const rangeSpan = max - min;
    let barPos = -1;
    if (showBar) {
        const clamped = Math.max(min, Math.min(max, userRank));
        barPos = ((clamped - min) / rangeSpan) * 100;
    }

    return (
        <div className="relative overflow-hidden rounded-xl border border-zinc-200/80 bg-gradient-to-br from-zinc-50 to-white p-4 dark:border-white/10 dark:from-zinc-900/80 dark:to-zinc-900/40">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex max-w-full items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M3 3v18h18" />
                            <path d="m7 14 4-4 4 4 5-5" />
                        </svg>
                    </div>
                    <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="text-xs font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">{t("排名限制")}</span>
                        <div className="flex flex-wrap items-baseline gap-x-1.5 whitespace-nowrap font-mono text-lg font-black tabular-nums text-zinc-900 dark:text-white">
                            {hasMin && <span>{formatRank(rankMin!)}</span>}
                            {hasMin && hasMax && <span className="text-sm font-bold text-zinc-400">—</span>}
                            {hasMax && <span>{formatRank(rankMax!)}</span>}
                            {hasMin !== hasMax && (
                                <span className="font-sans text-sm font-bold text-zinc-400">{hasMin ? t("及以下") : t("及以上")}</span>
                            )}
                            {modeIcon && <i className={`${modeIconClass} text-sm text-zinc-400 dark:text-zinc-500`} />}
                        </div>
                    </div>
                </div>
                {hasUserRank && (
                    <div className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold ${
                        isInRange
                            ? "bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                            : "bg-red-500/15 text-red-700 dark:bg-red-500/20 dark:text-red-300"
                    }`}>
                        {isInRange ? (
                            <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                                <path fillRule="evenodd" d="M16.704 5.29a1 1 0 010 1.42l-8 8a1 1 0 01-1.42 0l-4-4a1 1 0 011.42-1.42L8 12.58l7.29-7.29a1 1 0 011.414 0z" clipRule="evenodd" />
                            </svg>
                        ) : (
                            <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                                <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                            </svg>
                        )}
                        {t("您当前")} {formatRank(userRank)}
                    </div>
                )}
            </div>

            {showBar && (
                <div className="mt-3.5">
                    <div className="relative h-2 rounded-full bg-zinc-200 dark:bg-white/10">
                        <div
                            className={`absolute inset-y-0 left-0 rounded-full ${
                                isInRange ? "bg-emerald-500/40" : "bg-red-500/40"
                            }`}
                            style={{ width: "100%" }}
                        />
                        <div
                            className={`absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md dark:border-zinc-900 ${
                                isInRange ? "bg-emerald-500" : "bg-red-500"
                            }`}
                            style={{ left: `${Math.max(0, Math.min(100, barPos))}%` }}
                        />
                    </div>
                    <div className="mt-1.5 flex justify-between text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
                        <span>{t("排名更高")}</span>
                        <span>{t("排名更低")}</span>
                    </div>
                </div>
            )}
        </div>
    );
};


export const HomePage = ({tournament_info, initialNow}: { tournament_info: TournamentInfo; initialNow?: number }) => {
    const t = useTranslations();
    const now = useCurrentTime(initialNow);
    const registrationState = getRegistrationState(tournament_info, now);
    const hasRegistrationStarted = registrationState !== "upcoming";
    // ... 状态逻辑保持不变 ...
    const currentUser = useContext(CurrentUserContext);
    const {isOpen, onOpen, onClose, onOpenChange} = useDisclosure();
    const {isOpen: isIconOpen, onOpen: onIconOpen, onClose: onIconClose, onOpenChange: onIconOpenChange} = useDisclosure();
    const [errMsg, setErrMsg] = useState('');
    const [teams, setTeams] = useState<Team[]>([]);
    const [iconUrl, setIconUrl] = useState('');
    const [teamName, setTeamName] = useState('');
    const [isUpdatingIcon, setIsUpdatingIcon] = useState(false);
    const [iconErrMsg, setIconErrMsg] = useState('');
    const [formData, setFormData] = useState<RegistrationInfo>({
        tournament: tournament_info.abbreviation,
        uid: currentUser?.currentUser?.uid,
        qqNumber: '',
        isFirstTimeStaff: undefined,
        tournamentExperience: '',
        selectedPositions: [],
        otherDetails: '',
        additionalComments: ''
    });
    const [members, setMembers] = useState<Player[]>([]);
    const [showStaffErrors, setShowStaffErrors] = useState(false);
    const staffFormRef = useRef<HTMLDivElement>(null);
    const staffFieldErrors = {
        qqNumber: !formData.qqNumber.trim() ? "请填写 QQ 号" : !/^\d+$/.test(formData.qqNumber.trim()) ? "QQ 号只能包含数字" : "",
        isFirstTimeStaff: formData.isFirstTimeStaff === undefined ? "请选择是否首次担任 Staff" : "",
        selectedPositions: formData.selectedPositions.length === 0 ? "请至少选择一个意向职位" : "",
    };
    const [qqCopied, setQqCopied] = useState(false);

    useEffect(() => {
        const fetchData = async () => {
            if (currentUser?.currentUser?.uid) {
                const data = await getPlayers(tournament_info.abbreviation);
                setMembers(data.players);
                setTeams(data.groups || []);
            }
        };
        fetchData();
    }, [currentUser, tournament_info.abbreviation]);

    const resetRegistrationForm = useCallback(() => {
        setErrMsg('');
        setShowStaffErrors(false);
        setFormData({
            tournament: tournament_info.abbreviation,
            uid: currentUser?.currentUser?.uid,
            qqNumber: '',
            isFirstTimeStaff: undefined,
            tournamentExperience: '',
            selectedPositions: [],
            otherDetails: '',
            additionalComments: ''
        });
    }, [currentUser?.currentUser?.uid, tournament_info.abbreviation]);

    const handleOpenStaffModal = useCallback(() => {
        resetRegistrationForm();
        onOpen();
    }, [onOpen, resetRegistrationForm]);

    const handleOpenChange = useCallback((open: boolean) => {
        onOpenChange();
        if (!open) {
            resetRegistrationForm();
        }
    }, [onOpenChange, resetRegistrationForm]);

    const handleRegistration = async (onClose: () => void) => {
        setShowStaffErrors(true);
        setErrMsg('');
        if (Object.values(staffFieldErrors).some(Boolean)) {
            requestAnimationFrame(() => {
                const invalidField = staffFormRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
                const input = invalidField?.matches('input') ? invalidField : invalidField?.querySelector<HTMLElement>('input, [tabindex="0"]');
                input?.focus({preventScroll: true});
                invalidField?.scrollIntoView({block: "center"});
            });
            return;
        }
        if (getRegistrationState(tournament_info) === "closed") {
            setErrMsg("该比赛报名已结束");
            return;
        }
        const res = await fetch(siteConfig.backend_url + '/api/tournament-info', {
            'method': 'POST',
            'body': JSON.stringify({...formData, qqNumber: formData.qqNumber.trim()}),
            credentials: 'include',
            'headers': {'Content-Type': 'application/json'}
        })
        if (res.status != 200) {
            setErrMsg(await res.text());
        } else {
            onClose();
            alert(t("报名成功"));
        }
    };

    let userRank: number = 0;
    const currentUserStats = currentUser?.currentUser?.statistics_rulesets;
    if (currentUserStats) {
        switch (tournament_info.mode) {
            case 'fruits': userRank = currentUserStats.fruits?.global_rank ?? 0; break;
            case 'osu': userRank = currentUserStats.osu?.global_rank ?? 0; break;
            case 'taiko': userRank = currentUserStats.taiko?.global_rank ?? 0; break;
            case 'mania': userRank = currentUserStats.mania?.global_rank ?? 0; break;
            case 'all': userRank = currentUserStats.osu?.global_rank ?? 0; break;
        }
    }

    const regNotAvailable = userRank
        && (
            (tournament_info.rank_min && userRank < tournament_info.rank_min) ||
            (tournament_info.rank_max && userRank > tournament_info.rank_max) ||
            registrationState !== "open"
        );
    const hasRegistrationEnded = registrationState === "closed";
    const registrationPendingNotice = (
        <Alert status="default" className={`${alertToneClass.default} rounded-lg border-l-[3px] px-4 py-3`}>
            <Alert.Content>
                <Alert.Title>{t("报名尚未开始")}</Alert.Title>
                <Alert.Description><TournamentTime value={tournament_info.registration_start_time} />{t("（当地时间）开放报名")}</Alert.Description>
            </Alert.Content>
        </Alert>
    );

    // end_date is a calendar date, not a timezone-dependent instant.
    const formatDate = (dateStr: string) => dateStr.slice(0, 10).replaceAll('-', '/');
    const isRegistered = members.some((member) => member.player && member.uid === currentUser?.currentUser?.uid);
    const myTeam = tournament_info.is_group
        ? teams.find(t => t.captains.includes(currentUser?.currentUser?.uid ?? -1))
        : null;
    const bgSrc = tournament_info.pic_url;
    const themeColor = normalizeTournamentThemeColor(tournament_info.theme_color);
    const themeStyle = themeColor
        ? {
            "--accent": themeColor,
            "--tournament-hero-border": `color-mix(in srgb, ${themeColor} 38%, transparent)`,
            "--tournament-hero-shadow": `0 20px 70px color-mix(in srgb, ${themeColor} 20%, transparent)`,
            "--tournament-panel-bg": `linear-gradient(135deg, color-mix(in srgb, ${themeColor} 12%, rgb(250 250 250)) 0%, rgb(250 250 250 / 0.96) 52%, rgb(250 250 250 / 0.92) 100%)`,
            "--tournament-panel-bg-dark": `linear-gradient(135deg, color-mix(in srgb, ${themeColor} 16%, rgb(9 9 11)) 0%, rgb(9 9 11 / 0.96) 58%, rgb(9 9 11 / 0.92) 100%)`,
        } as React.CSSProperties
        : undefined;
    const iconModalState = {
        isOpen: isIconOpen,
        setOpen: onIconOpenChange,
        open: onIconOpen,
        close: onIconClose,
        toggle: () => onIconOpenChange(!isIconOpen),
    };
    const staffModalState = {
        isOpen,
        setOpen: handleOpenChange,
        open: handleOpenStaffModal,
        close: onClose,
        toggle: () => handleOpenChange(!isOpen),
    };
    return (
        <div
            className="flex flex-col gap-6 w-full max-w-7xl mx-auto px-2 pb-10"
            style={themeStyle}
        >
            {tournament_info.status !== 'approved' && (
                <div className={`
                    w-full p-4 rounded-xl border flex flex-col gap-3 shadow-sm transition-all
                    ${tournament_info.status === 'rejected' 
                        ? 'bg-danger-50 dark:bg-danger-900/20 border-danger-200 dark:border-danger-900 text-danger' 
                        : 'bg-warning-50 dark:bg-warning-900/20 border-warning-200 dark:border-warning-900 text-warning-600'}
                `}>
                    {/* 第一行：状态标签 + 提示文字 */}
                    <div className="flex flex-wrap items-center gap-3">
                        <Chip
                            color={statusColorMap[tournament_info.status]}
                            variant="primary"
                            className="text-white font-bold border-none"
                            size="sm"
                        >
                            {t(statusLabelMap[tournament_info.status])}
                        </Chip>
                        <span className="font-bold text-sm sm:text-base opacity-90">
                            {t("当前页面未对外公开，仅管理员与主办方可见。")}
                        </span>
                    </div>

                    {/* 第二行：驳回理由详情 (仅在被驳回且有理由时显示) */}
                    {tournament_info.status === 'rejected' && tournament_info.reject_reason && (
                        <div className="flex items-start gap-2 bg-white/60 dark:bg-black/20 p-3 rounded-lg text-sm border border-danger-200/50 dark:border-danger-900/50">
                            <svg className="w-5 h-5 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                            </svg>
                            <div className="flex flex-col gap-1">
                                <span className="font-bold opacity-80 text-xs uppercase tracking-wider">
                                    {t("驳回理由")}
                                </span>
                                <span className="font-medium leading-relaxed">
                                    {tournament_info.reject_reason}
                                </span>
                            </div>
                        </div>
                    )}
                </div>
            )}

            <div
                className="relative w-full overflow-hidden rounded-2xl border border-zinc-200/70 bg-zinc-50 shadow-[0_16px_38px_rgba(15,23,42,0.08)] group dark:border-white/[0.10] dark:bg-zinc-950 dark:shadow-[0_18px_45px_rgba(0,0,0,0.34)]"
                style={themeColor ? {borderColor: "var(--tournament-hero-border)", boxShadow: "var(--tournament-hero-shadow)"} : undefined}
            >
{themeColor && (
                    <div className="absolute inset-x-0 top-0 z-40 h-1 bg-primary" />
                )}

                {bgSrc && (
                    <div className="absolute inset-0 z-0">
                        <NextImage
                            src={bgSrc}
                            alt=""
                            fill
                            sizes="100vw"
                            className="object-cover blur-[60px] opacity-50 scale-125"
                            quality={10}
                        />
                        {/* 黑色遮罩，增强文字对比度 */}
                        <div className="absolute inset-0 bg-gradient-to-b from-white/5 via-transparent to-zinc-50/20 dark:bg-none dark:bg-black/20" />
                    </div>
                )}

                {/* --- 主体层 --- */}
                <div className="relative z-10 w-full aspect-video md:aspect-[21/9] flex items-center justify-center">
                    {bgSrc ? (
                        <NextImage
                            src={bgSrc}
                            alt={tournament_info.name}
                            width={1200}
                            height={600}
                            sizes="(max-width: 768px) 100vw, (max-width: 1280px) calc(100vw - 3rem), 1280px"
                            style={{ width: '100%', height: '100%' }}
                            className="w-full h-full object-contain drop-shadow-2xl z-10"
                            priority
                        />
                    ) : (
                        <TournamentFallback name={tournament_info.name} className="aspect-video md:aspect-[21/9]" />
                    )}
                </div>

                <div className="
                    relative z-30 flex flex-col justify-between gap-4
                    p-5 md:p-8

                    /* === 手机端样式 === */
                    bg-zinc-50/95 border-t border-zinc-200/70 dark:bg-zinc-950/95 dark:border-white/10  /* 纯色背景，有顶部分割线 */

                    /* === 电脑端样式 (覆盖手机端) === */
                    md:border-t-0                        /* 移除分割线 */
                    md:bg-zinc-50/95 md:dark:bg-zinc-950/95
                    md:flex-row md:items-end             /* 左右布局，底部对齐 */
                    [background:var(--tournament-panel-bg)] dark:[background:var(--tournament-panel-bg-dark)]
                "
                >

                    {/* 左侧：标题与信息 */}
                    <div className="flex flex-col gap-2 w-full md:w-auto flex-1 min-w-0">
                        {/* 标题 */}
                        <h1 className="text-xl md:text-3xl font-extrabold text-slate-700 tracking-tight leading-tight dark:text-white">
                            {tournament_info.name}
                        </h1>

                        {tournament_info.description && (
                            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
                                {tournament_info.description}
                            </p>
                        )}

                        {/* 标签组 */}
                        <div className="flex flex-wrap gap-2 items-center mt-1">
                            <Chip color="accent" size="sm" variant="primary" className="uppercase shadow-sm md:text-md">
                                {tournament_info.mode}
                            </Chip>
                            <Chip size="sm" variant="soft" className="border border-zinc-200/70 bg-white/75 text-zinc-600 shadow-sm backdrop-blur-md dark:text-zinc-300 dark:bg-white/5 dark:border-white/10 dark:md:text-white/90 dark:md:bg-white/10">
                                <CalendarIcon/>
                                <TournamentTime value={tournament_info.start_date} /> - {formatDate(tournament_info.end_date)}
                            </Chip>
                        </div>
                    </div>

                    {/* 右侧：按钮组 */}
                    {/* 手机端 Grid (两列)，电脑端 Flex */}
                    <div className="grid grid-cols-2 gap-3 w-full md:w-auto md:flex md:flex-wrap shrink-0 mt-2 md:mt-0">
                        {tournament_info.links.map((link) => (
                            <a
                                key={link.name}
                                href={link.url}
                                target="_blank"
                                rel="noreferrer"
                                className="
                                    inline-flex w-full items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm transition-colors md:w-auto sm:h-10 md:h-11
                                    border-zinc-200/80 bg-white/80 text-zinc-900 shadow-sm
                                    hover:bg-white hover:border-zinc-300
                                    dark:border-white/10 dark:bg-white/5 dark:text-white
                                    dark:hover:bg-white/10 dark:hover:border-white/50
                                    font-medium backdrop-blur-md
                                    md:text-base
                                "
                            >
                                <LinkIcon />
                                {link.name}
                            </a>
                        ))}
                    </div>
                </div>
            </div>

            <Card className="relative overflow-hidden border border-zinc-200/80 bg-white/95 shadow-[0_14px_34px_rgba(15,23,42,0.07)] dark:border-white/[0.06] dark:bg-zinc-900/70 dark:shadow-[0_14px_34px_rgba(0,0,0,0.24)]">
                {themeColor && <div className="absolute inset-x-0 top-0 z-10 h-1 bg-primary" />}
                <Card.Content className="p-0">
                    <section className="px-6 py-6 md:px-8 md:py-7">
                        <div className="flex items-center justify-between gap-3">
                            <h2 className="font-bold text-lg">{t("Staff 报名")}</h2>
                        </div>
                        <div className="mt-4 whitespace-pre-wrap text-zinc-600 leading-relaxed dark:text-zinc-300 text-sm sm:text-base">
                            {tournament_info.staff_registration_info}
                        </div>
                        {!hasRegistrationEnded && (
                            <div className="mt-4">
                                <RegistrationCountdown deadline={tournament_info.start_date} now={now} />
                            </div>
                        )}
                        <div className="mt-5">
                            {hasRegistrationEnded ? (
                                <Alert status="warning" className={`${alertToneClass.warning} rounded-lg border-l-[3px] px-4 py-3`}>
                                    <Alert.Content>
                                        <Alert.Title>{t("该比赛报名已结束")}</Alert.Title>
                                    </Alert.Content>
                                </Alert>
                            ) : currentUser?.currentUser ? (
                                <Button onPress={handleOpenStaffModal} variant="primary" className="font-bold w-full sm:w-auto" size="lg">
                                    {t("立即报名 Staff")}
                                </Button>
                            ) : (
                                <Alert status="warning" className={`${alertToneClass.warning} rounded-lg border-l-[3px] px-4 py-3`}>
                                    <Alert.Content>
                                        <Alert.Title>{t("请登录后进行 Staff 报名")}</Alert.Title>
                                    </Alert.Content>
                                </Alert>
                            )}
                        </div>
                    </section>

                    <Separator className="bg-zinc-200/80 dark:bg-white/[0.06]" />

                    <section className="px-6 py-6 md:px-8 md:py-7">
                        <h2 className="font-bold text-lg">{t("赛程")}</h2>
                        {tournament_info.tournament_schedule_info
                            ? <div className="mt-4 whitespace-pre-wrap text-zinc-600 leading-relaxed dark:text-zinc-300 font-mono">
                                {tournament_info.tournament_schedule_info}
                              </div>
                            : <SectionEmpty text={t("暂无赛程信息")} />
                        }
                    </section>

                    <Separator className="bg-zinc-200/80 dark:bg-white/[0.06]" />

                    <section className="px-6 py-6 md:px-8 md:py-7">
                        <h2 className="font-bold text-lg">{t("奖金")}</h2>
                        {tournament_info.prize_info
                            ? <div className="mt-4 whitespace-pre-wrap text-zinc-600 leading-relaxed dark:text-zinc-300">
                                {tournament_info.prize_info}
                              </div>
                            : <SectionEmpty text={t("暂无奖金信息")} />
                        }
                    </section>

                    <Separator className="bg-zinc-200/80 dark:bg-white/[0.06]" />

                    <section className="px-6 py-6 md:px-8 md:py-7">
                        <h2 className="font-bold text-lg">{t("选手报名")}</h2>

                        <div className="mt-4 flex flex-col gap-4">
                            {registrationState === "open" && (
                                <RegistrationCountdown deadline={tournament_info.start_date} now={now} />
                            )}

                            {(tournament_info.rank_max || tournament_info.rank_min) && (
                                <RankLimitCard
                                    rankMin={tournament_info.rank_min}
                                    rankMax={tournament_info.rank_max}
                                    userRank={userRank}
                                    mode={tournament_info.mode}
                                />
                            )}

                            {tournament_info.registration_info && (
                                <div className="whitespace-pre-wrap text-zinc-600 leading-relaxed dark:text-zinc-300">
                                    {tournament_info.registration_info}
                                </div>
                            )}

                            {tournament_info.qq_group && isRegistered && (
                                <div className="flex items-center gap-2 rounded-lg border-l-[3px] border-l-emerald-400 bg-emerald-50/80 p-3 text-emerald-800 dark:bg-emerald-400/[0.08] dark:text-emerald-100">
                                    <span className="text-success font-bold text-sm">{t("QQ群:")}</span>
                                    <button
                                        type="button"
                                        className="rounded-lg bg-emerald-500/15 px-2 py-1 text-sm font-bold text-emerald-700 transition-all duration-150 hover:bg-emerald-500/20 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 dark:text-emerald-200"
                                        onClick={() => {
                                            navigator.clipboard.writeText(tournament_info.qq_group!.toString());
                                            setQqCopied(true);
                                            setTimeout(() => setQqCopied(false), 2000);
                                        }}
                                    >
                                        {tournament_info.qq_group.toString()}
                                    </button>
                                    {qqCopied ? (
                                        <span className="text-xs font-bold text-emerald-600 dark:text-emerald-300">{t("已复制")}</span>
                                    ) : (
                                        <span className="text-xs text-success-600">{t("(报名后请务必加群)")}</span>
                                    )}
                                </div>
                            )}

                            <div className="mt-2">
                                {!hasRegistrationStarted ? registrationPendingNotice : hasRegistrationEnded ? (
                                    <Alert status="warning" className={`${alertToneClass.warning} rounded-lg border-l-[3px] px-4 py-3`}>
                                        <Alert.Content>
                                            <Alert.Title>{t("该比赛报名已结束")}</Alert.Title>
                                        </Alert.Content>
                                    </Alert>
                                ) : !currentUser?.currentUser ? (
                                    <Alert status="warning" className={`${alertToneClass.warning} rounded-lg border-l-[3px] px-4 py-3`}>
                                        <Alert.Content>
                                            <Alert.Title>{t("请点击右上角登录后进行赛事报名")}</Alert.Title>
                                        </Alert.Content>
                                    </Alert>
                                ) : (
                                    <div className="flex flex-col gap-3">
                                        {regNotAvailable ? (
                                            <Alert status="danger" className={`${alertToneClass.danger} rounded-lg border-l-[3px] px-4 py-3`}>
                                                <Alert.Content>
                                                    <Alert.Title>{t("您不符合报名条件")}</Alert.Title>
                                                    <Alert.Description>{t("当前排名 #{0} 不在限制范围内", userRank)}</Alert.Description>
                                                </Alert.Content>
                                            </Alert>
                                        ) : (
                                            <div className="flex flex-col sm:flex-row gap-4 justify-start">
                                                <Tooltip>
                                                    <Tooltip.Trigger>
                                                        <Button
                                                            variant="primary"
                                                            size="lg"
                                                            className="font-bold w-full sm:w-auto"
                                                            isDisabled={regNotAvailable || isRegistered}
                                                            onPress={async () => {
                                                                const res = await fetch(siteConfig.backend_url + `/api/reg?tournament_name=${encodeURIComponent(tournament_info.abbreviation)}`, {
                                                                    method: 'POST', credentials: 'include'
                                                                })
                                                                if (!res.ok) alert(await res.text());
                                                                else { alert(t("报名成功")); setMembers(await res.json()) }
                                                            }}
                                                        >
                                                            {isRegistered ? t("已报名") : t("立即报名比赛")}
                                                        </Button>
                                                    </Tooltip.Trigger>
                                                    <Tooltip.Content>{t("排名需符合赛事要求才能报名")}</Tooltip.Content>
                                                </Tooltip>

                                                {isRegistered && (
                                                    <Button
                                                        variant="danger-soft"
                                                        size="lg"
                                                        className="w-full sm:w-auto"
                                                        onPress={async () => {
                                                            const res = await fetch(siteConfig.backend_url + `/api/del_reg?tournament_name=${encodeURIComponent(tournament_info.abbreviation)}`, {
                                                                method: 'DELETE', credentials: 'include'
                                                            })
                                                            if (!res.ok) alert(await res.text());
                                                            else { alert(t("取消报名成功")); setMembers(await res.json()) }
                                                        }}
                                                    >
                                                        {t("取消报名")}
                                                    </Button>
                                                )}
                                            </div>
                                        )}

                                        {isRegistered && (
                                            <Alert status="success" className={`${alertToneClass.success} rounded-lg border-l-[3px] px-4 py-3`}>
                                                <Alert.Content>
                                                    <Alert.Title>{t("您已成功报名")}</Alert.Title>
                                                </Alert.Content>
                                            </Alert>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    </section>
                </Card.Content>
            </Card>


            {/* 队伍管理 (仅队长可见) */}
            {myTeam && (
                <Card className="overflow-hidden border border-zinc-200 bg-white shadow-md dark:border-white/[0.10] dark:bg-zinc-900/90 dark:shadow-[0_12px_30px_rgba(0,0,0,0.26)]">
                    <Card.Header className="flex items-center justify-between bg-zinc-50 px-6 py-4 dark:bg-white/[0.04]">
                        <div className="font-bold text-lg">{t("我的队伍")}</div>
                        <Chip size="sm" color="warning" variant="soft">{t("队长")}</Chip>
                    </Card.Header>
                    <Card.Content className="px-6 py-4 flex flex-col gap-4">
                        {/* 队伍基本信息 */}
                        <div className="flex items-center gap-4">
                            <Avatar className="h-16 w-16 shrink-0 border-2 border-default-200 text-large">
                                <Avatar.Image src={myTeam.icon_url} alt={myTeam.name}/>
                                <Avatar.Fallback>{myTeam.name.charAt(0) || "?"}</Avatar.Fallback>
                            </Avatar>
                            <div className="flex flex-col gap-1 min-w-0">
                                <span className="font-bold text-lg truncate">{myTeam.name}</span>
                                <span className="text-sm text-default-400">
                                    {myTeam.captains.length + myTeam.members.length} {t("名成员")}
                                </span>
                            </div>
                            {myTeam.is_verified ? (
                                <Chip size="sm" color="success" variant="soft" className="ml-auto shrink-0">{t("已审核锁定")}</Chip>
                            ) : (
                                <Button
                                    className="ml-auto shrink-0"
                                   
                                    onPress={() => {
                                        setIconUrl(myTeam.icon_url || '');
                                        setTeamName(myTeam.name);
                                        setIconErrMsg('');
                                        onIconOpen();
                                    }}
                                >
                                    {t("编辑队伍信息")}
                                </Button>
                            )}
                        </div>

                        <Separator />

                        {/* 队员列表 */}
                        <div className="flex flex-col gap-3">
                            {myTeam.captains.length > 0 && (
                                <div>
                                    <span className="text-xs font-bold text-warning uppercase mb-2 block">{t("队长")}</span>
                                    <div className="flex flex-wrap gap-2">
                                        {myTeam.captains.map(uid => {
                                            const p = members.find(m => m.uid === uid);
                                            return (
                                                <Chip
                                                    key={uid}
                                                    variant="soft"
                                                    color="warning"
                                                >
                                                    <Avatar className="h-5 w-5">
                                                        <Avatar.Image src={`https://a.ppy.sh/${uid}`} alt={p?.name || `#${uid}`}/>
                                                        <Avatar.Fallback>{p?.name?.[0] ?? "?"}</Avatar.Fallback>
                                                    </Avatar>
                                                    {p?.name || `#${uid}`}
                                                </Chip>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                            {myTeam.members.length > 0 && (
                                <div>
                                    <span className="text-xs font-bold text-default-500 uppercase mb-2 block">{t("队员")}</span>
                                    <div className="flex flex-wrap gap-2">
                                        {myTeam.members.map(uid => {
                                            const p = members.find(m => m.uid === uid);
                                            return (
                                                <Chip
                                                    key={uid}
                                                    variant="soft"
                                                >
                                                    <Avatar className="h-5 w-5">
                                                        <Avatar.Image src={`https://a.ppy.sh/${uid}`} alt={p?.name || `#${uid}`}/>
                                                        <Avatar.Fallback>{p?.name?.[0] ?? "?"}</Avatar.Fallback>
                                                    </Avatar>
                                                    {p?.name || `#${uid}`}
                                                </Chip>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>
                    </Card.Content>
                </Card>
            )}

            {/* 队伍信息编辑模态框 */}
            <Modal state={iconModalState}>
                <Modal.Backdrop variant="blur">
                    <Modal.Container>
                        <Modal.Dialog>
                            <Modal.Header>
                                <Modal.Heading>{t("编辑队伍信息")}</Modal.Heading>
                            </Modal.Header>
                            <Separator />
                            <Modal.Body className="py-6 flex flex-col gap-4">
                                <div className="flex justify-center">
                                    <Avatar className="h-24 w-24 border-2 border-default-200 text-large">
                                        <Avatar.Image src={iconUrl || undefined} alt={teamName}/>
                                        <Avatar.Fallback>{teamName.charAt(0) || "?"}</Avatar.Fallback>
                                    </Avatar>
                                </div>
                                <label className="flex flex-col gap-1 text-sm">
                                    <span className="font-bold text-zinc-700 dark:text-zinc-300">{t("队伍名称")}</span>
                                    <Input value={teamName} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTeamName(e.target.value)} />
                                </label>
                                <ImageUploadField
                                    label={t("队伍图标")}
                                    value={iconUrl}
                                    onChange={setIconUrl}
                                    purpose="team-icon"
                                    description={t("推荐使用正方形图片")}
                                />
                                {iconErrMsg && (
                                    <Alert status="danger" className={`${alertToneClass.danger} rounded-lg border-l-[3px] px-4 py-3`}>
                                        <Alert.Content>
                                            <Alert.Title>{t(iconErrMsg)}</Alert.Title>
                                        </Alert.Content>
                                    </Alert>
                                )}
                            </Modal.Body>
                            <Separator />
                            <Modal.Footer>
                                <Button variant="danger-soft" onPress={onIconClose}>{t("取消")}</Button>
                                <Button
                                    variant="primary"
                                    className="font-bold"
                                    isPending={isUpdatingIcon}
                                    onPress={async () => {
                                        if (!teamName.trim()) {
                                            setIconErrMsg('队伍名称不能为空');
                                            return;
                                        }
                                        setIsUpdatingIcon(true);
                                        setIconErrMsg('');
                                        try {
                                            const res = await fetch(
                                                siteConfig.backend_url + `/api/update-team-icon?tournament_name=${encodeURIComponent(tournament_info.abbreviation)}&team_name=${encodeURIComponent(myTeam!.name)}`,
                                                {
                                                    method: 'PATCH',
                                                    body: JSON.stringify({icon_url: iconUrl, name: teamName.trim()}),
                                                    headers: {'Content-Type': 'application/json'},
                                                    credentials: 'include'
                                                }
                                            );
                                            if (!res.ok) {
                                                setIconErrMsg(await res.text());
                                            } else {
                                                setTeams(prev => prev.map(t =>
                                                    t.name === myTeam!.name
                                                        ? {...t, icon_url: iconUrl, name: teamName.trim()}
                                                        : t
                                                ));
                                                onIconClose();
                                                alert(t("队伍信息更新成功"));
                                            }
                                        } catch {
                                            setIconErrMsg('网络请求失败');
                                        } finally {
                                            setIsUpdatingIcon(false);
                                        }
                                    }}
                                >
                                    {t("保存")}
                                </Button>
                            </Modal.Footer>
                        </Modal.Dialog>
                    </Modal.Container>
                </Modal.Backdrop>
            </Modal>

            {/* Staff 模态框保持不变 */}
             <Modal state={staffModalState}>
                 <Modal.Backdrop variant="blur">
                    <Modal.Container size="lg" scroll="inside">
                        <Modal.Dialog>
                            <Modal.Header className="flex flex-col gap-1 text-xl">
                                <Modal.Heading>{t("报名 Staff -")} {tournament_info.abbreviation}</Modal.Heading>
                            </Modal.Header>
                            <Separator />
                            <Modal.Body ref={staffFormRef} className="py-6 flex flex-col gap-6 max-h-[70vh] overflow-y-auto">
                                <Alert status="default" className={`${alertToneClass.default} rounded-lg border-l-[3px] px-4 py-3`}>
                                    <Alert.Content>
                                        <Alert.Title>{t("请务必填写真实有效的信息，以便我们与您联系。标有 * 的项目为必填项。")}</Alert.Title>
                                    </Alert.Content>
                                </Alert>

                                <div className="flex flex-col gap-4">
                                    <TextField isRequired validationBehavior="aria" isInvalid={showStaffErrors && Boolean(staffFieldErrors.qqNumber)}
                                        value={formData.qqNumber} onChange={(value) => setFormData({...formData, qqNumber: value})}>
                                        <Label className="font-bold text-zinc-700 dark:text-zinc-300">{t("QQ号")}</Label>
                                        <Input inputMode="numeric" placeholder={t("请输入您的QQ号码")}/>
                                        <FieldError>{t(staffFieldErrors.qqNumber)}</FieldError>
                                    </TextField>

                                    <div className="flex flex-col gap-2">
                                        <RadioGroup
                                            isRequired
                                            validationBehavior="aria"
                                            isInvalid={showStaffErrors && Boolean(staffFieldErrors.isFirstTimeStaff)}
                                            className="gap-2"
                                            value={formData.isFirstTimeStaff === undefined ? null : formData.isFirstTimeStaff ? "yes" : "no"}
                                            onChange={(value: string) => setFormData({...formData, isFirstTimeStaff: value === "yes"})}
                                        >
                                            <Label className="text-sm font-bold text-zinc-700 dark:text-zinc-300">{t("是否第一次担任 Staff？")}</Label>
                                            <div className="flex flex-wrap gap-6">
                                            <Radio value="yes" className="!mt-0">
                                                <Radio.Content>
                                                    <Radio.Control><Radio.Indicator /></Radio.Control>
                                                    <span>{t("是")}</span>
                                                </Radio.Content>
                                            </Radio>
                                            <Radio value="no" className="!mt-0">
                                                <Radio.Content>
                                                    <Radio.Control><Radio.Indicator /></Radio.Control>
                                                    <span>{t("否")}</span>
                                                </Radio.Content>
                                            </Radio>
                                            </div>
                                            <FieldError>{t(staffFieldErrors.isFirstTimeStaff)}</FieldError>
                                        </RadioGroup>
                                    </div>
                                </div>
                                <label className="flex flex-col gap-1 text-sm">
                                    <span className="font-bold text-zinc-700 dark:text-zinc-300">{t("赛事经验 (选填)")}</span>
                                    <TextArea rows={3} placeholder={t("请简述您参与过的比赛及担任的职位...")}
                                              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setFormData({...formData, tournamentExperience: e.target.value})} />
                                </label>
                                <CheckboxGroup isRequired className="gap-3" value={formData.selectedPositions}
                                    validationBehavior="aria" isInvalid={showStaffErrors && Boolean(staffFieldErrors.selectedPositions)}
                                    onChange={(value: string[]) => setFormData({...formData, selectedPositions: value})}>
                                    <Label className="text-sm font-bold text-zinc-700 dark:text-zinc-300">{t("选择意向职位")}</Label>
                                    <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                                        {([
                                            [tournament_info.streamer, "直播"],
                                            [tournament_info.referee, "裁判"],
                                            [tournament_info.commentator, "解说"],
                                            [tournament_info.mappooler, "选图"],
                                            [tournament_info.custom_mapper, "作图"],
                                            [tournament_info.designer, "设计"],
                                            [tournament_info.scheduler, "赛程安排"],
                                            [tournament_info.map_tester, "测图"],
                                        ] as const).filter(([enabled]) => enabled).map(([, position]) => (
                                            <Checkbox key={position} value={position} className="!mt-0 min-w-0">
                                                <Checkbox.Content className="w-full gap-2 py-1">
                                                    <Checkbox.Control><Checkbox.Indicator /></Checkbox.Control>
                                                    <Label className="text-sm font-normal">{t(position)}</Label>
                                                </Checkbox.Content>
                                            </Checkbox>
                                        ))}
                                    </div>
                                    <FieldError>{t(staffFieldErrors.selectedPositions)}</FieldError>
                                </CheckboxGroup>
                                <div className="flex flex-col gap-4">
                                     <label className="flex flex-col gap-1 text-sm">
                                         <span className="font-bold text-zinc-700 dark:text-zinc-300">{t("其他说明 (选填)")}</span>
                                         <TextArea rows={2} placeholder={t("例如：擅长Mania 4K/7K，有作图经验等...")}
                                                   onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setFormData({...formData, otherDetails: e.target.value})} />
                                     </label>
                                     <label className="flex flex-col gap-1 text-sm">
                                         <span className="font-bold text-zinc-700 dark:text-zinc-300">{t("补充信息 (选填)")}</span>
                                         <TextArea rows={2}
                                                   onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setFormData({...formData, additionalComments: e.target.value})} />
                                     </label>
                                </div>
                                {errMsg && (
                                    <Alert status="danger" className={`${alertToneClass.danger} rounded-lg border-l-[3px] px-4 py-3`}>
                                        <Alert.Content>
                                            <Alert.Title>{t.feedback(errMsg)}</Alert.Title>
                                        </Alert.Content>
                                    </Alert>
                                )}
                            </Modal.Body>
                            <Separator />
                            <Modal.Footer>
                                <Button variant="danger-soft" onPress={onClose}>{t("取消")}</Button>
                                <Button variant="primary" onPress={() => handleRegistration(onClose)} className="font-bold">{t("提交报名")}</Button>
                            </Modal.Footer>
                        </Modal.Dialog>
                    </Modal.Container>
                </Modal.Backdrop>
            </Modal>
        </div>
    );
}

export type TournamentStatus = 'draft' | 'pending' | 'approved' | 'rejected' | 'hidden';


export interface TournamentInfo {
    name: string;
    abbreviation: string;
    start_date: string
    registration_start_time?: string | null;
    end_date: string
    pic_url: string;
    theme_color?: string;
    links: Link[];
    is_group: boolean;
    allow_warmup?: boolean;
    description?: string;
    staff_registration_info?: string;
    tournament_schedule_info?: string;
    registration_info?: string;
    prize_info?: string;
    rules_info?: string;
    rank_min?: number;
    rank_max?: number;
    referee: boolean;
    streamer: boolean;
    commentator: boolean;
    mappooler: boolean;
    custom_mapper: boolean;
    donator: boolean;
    designer: boolean;
    scheduler: boolean;
    map_tester: boolean;
    mode: string;
    is_verified?: boolean;
    qq_group?: number;
    status: TournamentStatus;
    reject_reason?: string;
}

type Link = {
    name: string;
    url: string;
}

export type RegistrationInfo = {
    tournament: string;
    uid?: number;
    qqNumber: string;
    isFirstTimeStaff?: boolean;
    tournamentExperience: string;
    selectedPositions: string[];
    otherDetails: string;
    additionalComments: string;
}

async function getPlayers(tournament_name: string, revalidate_time: number = 0): Promise<TournamentPlayers> {
    const res = await fetch(siteConfig.backend_url + '/api/players?tournament_name=' + encodeURIComponent(tournament_name),
        {next: {revalidate: revalidate_time}})
    return await res.json()
}

