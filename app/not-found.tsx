"use client";

import {useTranslations} from "@/components/language";
import {Navbar} from "@/components/navbar";

export default function NotFound() {
    const t = useTranslations();
    return (
        <>
            <Navbar/>
            <div className="container mx-auto pt-20 grow justify-center text-center">
                {t("没有这个页面哦>_<")}
            </div>
        </>
    )
}
