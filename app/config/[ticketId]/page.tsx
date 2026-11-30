import type {Metadata} from "next";

import {GroupModelConfigForm} from "@/components/group_model_config_form";
import {getTranslations} from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations();
    return {
        title: t("模型 API 安全配置"),
        description: t("为机器人安全配置独立的大模型 API"),
        robots: {
            index: false,
            follow: false,
            nocache: true,
        },
        referrer: "no-referrer",
    };
}

export const dynamic = "force-dynamic";

export default async function GroupModelConfigPage({
    params,
}: {
    params: Promise<{ticketId: string}>;
}) {
    const {ticketId} = await params;

    return <GroupModelConfigForm ticketId={ticketId}/>;
}
