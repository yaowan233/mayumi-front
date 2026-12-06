"use client";

import {tournamentPath} from "@/lib/tournament_routes";
import clsx from "clsx";
import NextLink from "next/link";
import {usePathname} from "next/navigation";
import {useEffect, useRef, useState} from "react";
import {useTournamentResource} from "@/lib/use_browser_resource";

import {GithubIcon, Logo} from "@/components/icons";
import {ThemeSwitch} from "@/components/theme-switch";
import {LanguageSwitch, useTranslations} from "@/components/language";
import {UserStatus} from "@/components/navbar_common";
import {NavigationFeedback} from "@/components/navigation-feedback";
import {siteConfig} from "@/config/site";

type NavItem = {
    href: string;
    label: string;
    resources?: readonly string[];
};

const tournamentNavResources: Record<string, readonly string[]> = {
    "/rules": ["/api/tournament_rule"],
    "/schedule": ["/api/schedule", "/api/players"],
    "/participants": ["/api/players"],
    "/mappools": ["/api/map_pools"],
    "/staff": ["/api/staff"],
};

function WarmTournamentResource({endpoint}: {endpoint: string}) {
    useTournamentResource(endpoint);
    return null;
}

function NavItemLink({item, active, className, onClick}: {
    item: NavItem;
    active: boolean;
    className: string;
    onClick: React.MouseEventHandler<HTMLAnchorElement>;
}) {
    const t = useTranslations();
    const [warming, setWarming] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    function cancelHover() {
        clearTimeout(timer.current);
    }
    useEffect(() => cancelHover, []);
    function warm() {
        cancelHover();
        const connection = (navigator as Navigator & {connection?: {saveData?: boolean}}).connection;
        if (item.resources && !active && !connection?.saveData) setWarming(true);
    }
    function stop() {
        cancelHover();
        setWarming(false);
    }

    return (
        <NextLink href={item.href} className={className} aria-current={active ? "page" : undefined} onClick={onClick}
            onPointerEnter={event => {
                if (event.pointerType === "mouse" && item.resources && !active) timer.current = setTimeout(warm, 100);
            }}
            onPointerLeave={stop}
            onPointerDown={event => { if (event.button === 0) warm(); }}
            onFocus={warm}
            onBlur={stop}>
            {t(item.label)}
            <NavigationFeedback/>
            {warming && !active && item.resources?.map(endpoint => <WarmTournamentResource key={endpoint} endpoint={endpoint}/>)}
        </NextLink>
    );
}

const navShellClass =
    "fixed inset-x-0 top-0 z-50 border-b border-zinc-200/80 bg-white/85 backdrop-blur-md supports-[backdrop-filter]:bg-white/70 dark:border-white/[0.08] dark:bg-black/85 dark:supports-[backdrop-filter]:bg-black/70";

const contentClass = "mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8";

const NavBrand = ({onClick}: { onClick?: React.MouseEventHandler<HTMLAnchorElement> }) => (
    <NextLink className="flex shrink-0 items-center gap-2" href="/" onClick={onClick}>
        <Logo className="h-8 w-8 text-primary"/>
        <span className="text-xl font-black tracking-normal text-zinc-950 dark:text-white">Mayumi</span>
    </NextLink>
);

const DesktopNavLink = ({item, active, onClick}: { item: NavItem; active: boolean; onClick: React.MouseEventHandler<HTMLAnchorElement> }) => {
    return (
        <NavItemLink
            className={clsx(
                "relative rounded-md px-3 py-2 text-sm font-bold transition-[color,background-color,transform] duration-150 motion-safe:active:scale-[0.98]",
                active
                    ? "bg-primary/15 text-primary"
                    : "text-zinc-800 hover:bg-zinc-900/[0.06] hover:text-zinc-950 dark:text-zinc-100 dark:hover:bg-white/[0.06] dark:hover:text-white"
            )}
            item={item}
            active={active}
            onClick={onClick}
        />
    );
};

const MobileMenuButton = ({open, onClick}: { open: boolean; onClick: () => void }) => {
    const t = useTranslations();
    const label = open ? t("关闭菜单") : t("打开菜单");
    return (
        <button
            type="button"
            aria-label={label}
            aria-expanded={open}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-zinc-800 transition-all duration-150 hover:bg-zinc-900/[0.06] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 dark:text-zinc-100 dark:hover:bg-white/[0.06] xl:hidden"
            onClick={onClick}
        >
            <span className="sr-only">{label}</span>
            <span className="flex flex-col gap-1.5">
                <span className={clsx("block h-0.5 w-5 rounded bg-current transition-transform", open && "translate-y-2 rotate-45")}/>
                <span className={clsx("block h-0.5 w-5 rounded bg-current transition-opacity", open && "opacity-0")}/>
                <span className={clsx("block h-0.5 w-5 rounded bg-current transition-transform", open && "-translate-y-2 -rotate-45")}/>
            </span>
        </button>
    );
};

const MobileMenu = ({
    open,
    items,
    pathname,
    onClick,
    children,
}: {
    open: boolean;
    items: NavItem[];
    pathname: string;
    onClick: () => void;
    children?: React.ReactNode;
}) => {
    return (
        <div hidden={!open} className="mobile-menu menu-reveal max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain border-t border-zinc-200/80 bg-white/95 px-4 py-4 shadow-2xl dark:border-white/[0.08] dark:bg-black/95 xl:hidden">
            <div className="mx-auto flex max-w-7xl flex-col gap-1">
                {children}
                {items.map((item) => {
                    const active = pathname === item.href;
                    return (
                        <NavItemLink
                            key={item.href}
                            className={clsx(
                                "rounded-lg px-3 py-2 text-base font-bold transition-colors",
                                active ? "bg-primary/15 text-primary" : "text-zinc-800 hover:bg-zinc-900/[0.06] dark:text-zinc-100 dark:hover:bg-white/[0.06]"
                            )}
                            item={item}
                            active={active}
                            onClick={onClick}
                        />
                    );
                })}
            </div>
        </div>
    );
};

export const Navbar = () => {
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const pathname = usePathname();

    const handleNavClick = () => setIsMenuOpen(false);

    return (
        <nav className={navShellClass}>
            <div className={contentClass}>
                <div className="flex min-w-0 items-center gap-4">
                    <MobileMenuButton open={isMenuOpen} onClick={() => setIsMenuOpen((value) => !value)}/>
                    <NavBrand onClick={handleNavClick}/>
                    <div className="hidden h-6 w-px bg-zinc-300 dark:bg-white/20 xl:block"/>
                    <div className="hidden items-center gap-1 xl:flex">
                        {siteConfig.navItems.map((item) => (
                            <DesktopNavLink
                                key={item.href}
                                item={item}
                                active={pathname === item.href}
                                onClick={handleNavClick}
                            />
                        ))}
                    </div>
                </div>
                <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                    <a
                        href={siteConfig.links.github}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="Github"
                        className="hidden h-9 w-9 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-900/[0.06] hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-white sm:inline-flex"
                    >
                        <GithubIcon size={22}/>
                    </a>
                    <LanguageSwitch/>
                    <div className="hidden sm:flex"><ThemeSwitch/></div>
                    <UserStatus/>
                </div>
            </div>
            <MobileMenu
                open={isMenuOpen}
                items={siteConfig.navItems}
                pathname={pathname}
                onClick={handleNavClick}
            >
                <div className="mb-2 flex sm:hidden"><ThemeSwitch/></div>
            </MobileMenu>
        </nav>
    );
};

export const TournamentNavbar = ({tournament_name}: { tournament_name: string }) => {
    const t = useTranslations();
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const pathname = usePathname();
    const tournamentHrefStart = tournamentPath(tournament_name);

    const items = siteConfig.tournamentNavItems.map((item) => ({
        ...item,
        href: `${tournamentHrefStart}${item.href}`,
        resources: tournamentNavResources[item.href],
    }));

    const handleNavClick = () => setIsMenuOpen(false);

    return (
        <nav className={navShellClass}>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-primary/70 to-transparent" />
            <div className="pointer-events-none absolute left-1/2 top-0 h-16 w-72 -translate-x-1/2 bg-primary/10 blur-3xl" />
            <div className={contentClass}>
                <div className="flex min-w-0 items-center gap-4">
                    <MobileMenuButton open={isMenuOpen} onClick={() => setIsMenuOpen((value) => !value)}/>
                    <NavBrand onClick={handleNavClick}/>
                    <div className="hidden items-center gap-1 xl:flex">
                        {items.map((item) => (
                            <DesktopNavLink
                                key={item.href}
                                item={item}
                                active={pathname === item.href}
                                onClick={handleNavClick}
                            />
                        ))}
                    </div>
                </div>
                <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                    <a
                        href={siteConfig.links.github}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="Github"
                        className="hidden h-9 w-9 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-900/[0.06] hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-white sm:inline-flex"
                    >
                        <GithubIcon size={22}/>
                    </a>
                    <LanguageSwitch/>
                    <div className="hidden sm:flex"><ThemeSwitch/></div>
                    <UserStatus/>
                </div>
            </div>
            <MobileMenu open={isMenuOpen} items={items} pathname={pathname} onClick={handleNavClick}>
                <div className="mb-2 flex sm:hidden"><ThemeSwitch/></div>
                <NextLink
                    className="rounded-lg px-3 py-2 text-base font-bold text-primary hover:bg-primary/10"
                    href="/"
                    onClick={handleNavClick}
                >
                    {t("返回首页")}
                    <NavigationFeedback/>
                </NextLink>
                <div className="my-2 h-px bg-white/[0.08]"/>
                <div className="px-3 pb-1 text-xs font-bold uppercase tracking-widest text-zinc-500">
                    {tournament_name}
                </div>
            </MobileMenu>
        </nav>
    );
};
