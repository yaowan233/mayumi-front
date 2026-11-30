"use client";
import {useTranslations} from "@/components/language";

import NextLink from "next/link";
import {useContext, useEffect, useRef, useState} from "react";

import CurrentUserContext from "@/app/user_context";
import {siteConfig} from "@/config/site";

const ADMIN_UID = 3162675;

export const UserStatus = () => {
    const t = useTranslations();
    const currentUser = useContext(CurrentUserContext);
    const [open, setOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!open) return;

        const onPointerDown = (event: PointerEvent) => {
            if (!menuRef.current?.contains(event.target as Node)) {
                setOpen(false);
            }
        };

        document.addEventListener("pointerdown", onPointerDown);
        return () => document.removeEventListener("pointerdown", onPointerDown);
    }, [open]);

    if (currentUser?.isLoading) {
        return <div role="status" aria-label={t("正在加载用户信息")} className="h-9 w-9 animate-pulse rounded-full bg-default-200 motion-reduce:animate-none"/>;
    }

    if (!currentUser?.currentUser) {
        return (
            <a
                className="inline-flex h-9 items-center justify-center rounded-xl bg-primary px-4 text-sm font-bold text-white shadow-lg shadow-primary/20 transition-colors hover:bg-primary/90"
                href={`https://osu.ppy.sh/oauth/authorize?client_id=${siteConfig.client_id}&redirect_uri=${siteConfig.web_url}/oauth&response_type=code&scope=public`}
            >
                {t("登录")}
            </a>
        );
    }

    const user = currentUser.currentUser;

    return (
        <div className="relative" ref={menuRef}>
            <button
                type="button"
                aria-label={t("用户菜单 - {0}", user.name)}
                aria-expanded={open}
                className="relative z-[60] flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-zinc-200 bg-white p-0.5 shadow-sm transition-all duration-150 hover:scale-105 hover:border-primary/60 hover:shadow-primary/20 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 dark:border-zinc-700 dark:bg-zinc-950 dark:hover:border-primary/70"
                onPointerDown={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    setOpen((value) => !value);
                }}
            >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                    src={`https://a.ppy.sh/${user.uid}`}
                    alt={user.name}
                    className="h-full w-full rounded-full object-cover"
                />
            </button>

            {open && (
                <div className="menu-reveal absolute right-0 top-12 z-[70] w-56 overflow-hidden rounded-xl border border-zinc-200 bg-white/95 py-2 text-sm text-zinc-900 shadow-2xl backdrop-blur-md dark:border-white/[0.08] dark:bg-zinc-950/95 dark:text-zinc-100">
                    <div className="border-b border-zinc-200 px-4 py-3 dark:border-white/[0.08]">
                        <p className="font-semibold text-zinc-500 dark:text-zinc-400">{t("登录用户")}</p>
                        <p className="truncate font-bold text-primary">{user.name}</p>
                    </div>
                    <NextLink
                        className="block px-4 py-2 font-medium hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
                        href="/user-info"
                        onClick={() => setOpen(false)}
                    >
                        {t("个人信息")}
                    </NextLink>
<NextLink
                        className="block px-4 py-2 font-medium hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
                        href="/tournament-management"
                        onClick={() => setOpen(false)}
                    >
                        {t("管理后台")}
                    </NextLink>
                    {user.uid === ADMIN_UID && (
                        <NextLink
                            className="flex items-center gap-2 px-4 py-2 font-bold text-primary hover:bg-primary/10 dark:hover:bg-primary/15"
                            href="/admin"
                            onClick={() => setOpen(false)}
                        >
                            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                            </svg>
                            {t("Admin 面板")}
                        </NextLink>
                    )}
                    <button
                        type="button"
                        className="mt-1 block w-full border-t border-zinc-200 px-4 py-2 text-left font-bold text-red-500 transition-colors active:bg-red-500/20 hover:bg-red-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40 dark:border-white/[0.08] dark:text-red-400"
                        onClick={async () => {
                            await fetch(`${siteConfig.backend_url}/api/logout`, {method: "POST", credentials: "include"});
                            currentUser?.setCurrentUser(null);
                            window.location.href = "/";
                        }}
                    >
                        {t("登出")}
                    </button>
                </div>
            )}
        </div>
    );
};
