"use client";

import {createContext, useContext, useState, type ReactNode} from "react";
import {useRouter} from "next/navigation";
import {ToggleButton, ToggleButtonGroup} from "@heroui/react";
import {localeCookie, translator, type Locale} from "@/lib/i18n/messages";

const LocaleContext = createContext<Locale>("zh-CN");
const ChangeLocaleContext = createContext<(value: Locale) => void>(() => {});
const translations = {"zh-CN": translator("zh-CN"), en: translator("en")};
export const useLocale = () => useContext(LocaleContext);
export const useTranslations = () => translations[useLocale()];

export function LanguageProvider({initialLocale, children}: {initialLocale: Locale; children: ReactNode}) {
    const [locale, setLocale] = useState(initialLocale);
    const router = useRouter();
    function select(value: Locale) {
        document.cookie = `${localeCookie}=${value}; Path=/; Max-Age=31536000; SameSite=Lax`;
        document.documentElement.lang = value;
        setLocale(value);
        router.refresh();
    }
    return <LocaleContext.Provider value={locale}><ChangeLocaleContext.Provider value={select}>
        {children}
    </ChangeLocaleContext.Provider></LocaleContext.Provider>;
}

const languageOptions = [
    {id: "zh-CN", label: "中文", name: "中文"},
    {id: "en", label: "EN", name: "English"},
] as const;

export function LanguageSwitch() {
    const locale = useLocale();
    const select = useContext(ChangeLocaleContext);
    return (
        <ToggleButtonGroup
            aria-label={locale === "en" ? "Language" : "语言"}
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={[locale]}
            onSelectionChange={keys => {
                const [value] = keys;
                if ((value === "zh-CN" || value === "en") && value !== locale) select(value);
            }}
            size="sm"
            isDetached
            className="shrink-0 gap-0.5 rounded-full border border-zinc-200/70 bg-white/60 p-0.5 shadow-sm dark:border-white/10 dark:bg-white/[0.04]"
        >
            {languageOptions.map(({id, label, name}) => (
                <ToggleButton
                    key={id}
                    id={id}
                    lang={id}
                    aria-label={name}
                    className="h-7 min-w-9 rounded-full bg-transparent px-2 text-xs font-bold text-zinc-600 data-[selected=true]:bg-primary/15 data-[selected=true]:text-primary dark:text-zinc-300"
                >
                    {label}
                </ToggleButton>
            ))}
        </ToggleButtonGroup>
    );
}
