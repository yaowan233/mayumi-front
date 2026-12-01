import "@/styles/globals.css";
import { Metadata, Viewport } from "next";
import Image from "next/image";
import { siteConfig } from "@/config/site";
import { fontSans } from "@/config/fonts";
import { Providers } from "./providers";
import clsx from "clsx";
import { UserProvider } from "@/app/user_context";
import React from "react";
import {LanguageProvider} from "@/components/language";
import {getLocale, getTranslations} from "@/lib/i18n/server";

// 1. 配置 Metadata (SEO & 社交分享)
export async function generateMetadata(): Promise<Metadata> {
    const locale = await getLocale();
    const t = await getTranslations();
    return {
        // 设置基础 URL，解决 OG Image 相对路径问题
        metadataBase: new URL(siteConfig.web_url),

        title: {
            default: siteConfig.name,
            template: `%s - ${siteConfig.name}`,
        },
        description: t(siteConfig.description),

        keywords: ["osu", "tournament", "mania", "catch", "taiko", "mayumi", "manager"],

        authors: [
            {
                name: "yaowan233",
                url: "https://github.com/yaowan233",
            },
        ],

        icons: {
            icon: [
                {url: "/favicon.ico?v=3", sizes: "16x16 32x32 48x48"},
                {url: "/icon1.png?v=3", sizes: "96x96", type: "image/png"},
                {url: "/icon0.svg?v=3", sizes: "any", type: "image/svg+xml"},
            ],
            apple: {url: "/apple-icon.png?v=3", sizes: "180x180", type: "image/png"},
        },
        other: {"yandex-tableau-widget": "logo=/tableau-logo.png, color=#006FEE"},

        // OpenGraph (Discord/QQ 分享预览)
        openGraph: {
            type: "website",
            locale: locale === "en" ? "en_US" : "zh_CN",
            url: siteConfig.web_url,
            title: siteConfig.name,
            description: t(siteConfig.description),
            siteName: siteConfig.name,
            // 如果你有 public/og-image.png，可以在这里配置
            // images: [
            //   {
            //     url: `/og-image.png`,
            //     width: 1200,
            //     height: 630,
            //     alt: siteConfig.name,
            //   },
            // ],
        },
    };
}

// 2. 配置 Viewport (移动端体验)
export const viewport: Viewport = {
    themeColor: [
        { media: "(prefers-color-scheme: light)", color: "white" },
        { media: "(prefers-color-scheme: dark)", color: "black" },
    ],
    width: "device-width",
    initialScale: 1,
    maximumScale: 1,
    userScalable: false, // 禁止缩放，体验更像 Native App
};

export default async function RootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const locale = await getLocale();
    const t = await getTranslations();
    return (
        <html lang={locale} suppressHydrationWarning>
            <head>
                <link rel="yandex-tableau-widget" href="/tableau.json"/>
            </head>
            <body
                className={clsx(
                    "min-h-screen bg-background text-foreground font-sans antialiased",
                    fontSans.variable
                )}
            >
                <Providers themeProps={{ attribute: "class", defaultTheme: "system", enableSystem: true }}>
                    <LanguageProvider initialLocale={locale}>
                        <UserProvider>
                            <div className="w-full relative flex flex-col min-h-dvh">
                                <main className="flex-grow w-full">
                                    {children}
                                </main>

                                <footer className="w-full flex flex-col items-center justify-center py-3 border-t border-white/5 mt-10">
                                    <a
                                        className="flex items-center gap-1 text-current"
                                        href="https://osu.ppy.sh/users/3162675"
                                        target="_blank"
                                        rel="noreferrer"
                                        title={t("yaowan233 OSU主页")}
                                    >
                                        <span className="text-default-600">Coded by</span>
                                        <p className="text-primary font-bold">yaowan233</p>
                                    </a>
                                    <a
                                        className="flex items-center gap-1 text-current mt-1"
                                        href="https://heroui.com?utm_source=next-app-template"
                                        target="_blank"
                                        rel="noreferrer"
                                        title="heroui.com homepage"
                                    >
                                        <span className="text-default-600 text-sm">Powered by</span>
                                        <p className="text-primary text-sm">HeroUI</p>
                                    </a>
                                    <a
                                        className="mt-2 text-sm text-default-600 hover:underline"
                                        href="https://beian.miit.gov.cn/"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                    >
                                        沪ICP备2026049450号
                                    </a>
                                    <a
                                        className="mt-1 flex items-center gap-1 text-sm text-default-600 hover:underline"
                                        href="https://beian.mps.gov.cn/#/query/webSearch?code=31011202023641"
                                        rel="noreferrer"
                                        target="_blank"
                                    >
                                        <Image
                                            src="/beian-icon.png"
                                            alt=""
                                            width={20}
                                            height={20}
                                            className="shrink-0"
                                            unoptimized
                                        />
                                        沪公网安备31011202023641号
                                    </a>
                                </footer>
                            </div>
                        </UserProvider>
                    </LanguageProvider>
                </Providers>
            </body>
        </html>
    );
}
