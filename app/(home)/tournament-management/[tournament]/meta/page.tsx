"use client"
import {tournamentNameFromParam, tournamentManagementPath} from "@/lib/tournament_routes";
import {useTranslations} from "@/components/language";
import {ManagementSkeleton} from "@/components/page_skeleton";
import {useEditBuffer, useManagementResource} from "@/lib/use_management_resource";
import React, {useContext, useState} from "react";
import CurrentUserContext from "@/app/user_context";
import {TournamentInfoForm} from "@/components/tournament_info_form";
import {Button, Card, } from "@heroui/react";
import {useRouter} from "next/navigation";
import {useManagedTournaments} from "@/lib/use_managed_tournaments";
import {invalidateScheduleWorkspace} from "@/lib/schedule_workspace";
import {canPublishManagedTournament} from "@/lib/tournament_management";
import {getTournamentMetaDraft, publishTournamentDraft, saveDraftSection} from "@/lib/tournament_drafts";
import {DraftAction, DraftSaveActions} from "@/components/draft_save_actions";
import {ManagementBackLink} from "@/components/management_back_link";
import {registrationTimeError} from "@/lib/tournament_timing";
const EditIcon = () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
         strokeLinecap="round" strokeLinejoin="round">
        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
    </svg>
);

export default function EditTournamentMetaPage(props: { params: Promise<{ tournament: string }> }) {
    const t = useTranslations();
    const params = React.use(props.params);
    const tournamentName = tournamentNameFromParam(params.tournament);
    const currentUser = useContext(CurrentUserContext);
    const router = useRouter();

    const [pendingAction, setPendingAction] = useState<DraftAction | null>(null);
    const [errMsg, setErrMsg] = useState('');
    const uid = currentUser?.currentUser?.uid;
    const managed = useManagedTournaments(uid);
    const tournament = managed.data?.find(item => item.abbreviation === tournamentName);
    const canPublish = canPublishManagedTournament(tournament, uid);
    const isApproved = tournament?.status === "approved";

    const draft = useManagementResource(["meta", tournamentName], () => getTournamentMetaDraft(tournamentName));
    const {value: formData, update: setFormData, finishEdit} = useEditBuffer(draft.data);

    if (managed.isLoading || draft.isLoading || currentUser?.isLoading) return <ManagementSkeleton page="meta"/>;

    if (!uid || !formData || managed.error || draft.error) return <p role="alert">{t("无法加载赛事信息，请刷新重试")}</p>;

    const handleUpdateTournament = async (action: DraftAction) => {
        setErrMsg('');
        if (!formData.name || !formData.abbreviation || !formData.mode || !formData.description || !formData.rules_info) {
            setErrMsg('请填写所有带 * 的必填字段');
            window.scrollTo({top: 0, behavior: 'smooth'});
            return;
        }

        const shouldPublish = action === "publish";
        const timeError = registrationTimeError(formData);
        if (timeError) {
            setErrMsg(timeError);
            return;
        }
        let draftSaved = false;
        setPendingAction(action);
        try {
            const saved = await saveDraftSection(tournamentName, "meta", formData);
            invalidateScheduleWorkspace(tournamentName);
            await draft.mutate(saved.data, {revalidate: false});
            finishEdit(formData);
            draftSaved = true;
            if (!shouldPublish) {
                alert(t("草稿已保存，公开页面尚未更新"));
                return;
            }

            const result = await publishTournamentDraft(tournamentName, {sections: ["meta"]});
            void managed.mutate();
            void draft.mutate();
            alert(result.message);
            if (result.new_abbr !== tournamentName) {
                router.replace(`${tournamentManagementPath(result.new_abbr)}/meta`);
            }
        } catch (e) {
            const message = e instanceof Error ? e.message : "请检查网络连接";
            setErrMsg(draftSaved ? `草稿已保存，但发布失败：${message}` : `保存失败：${message}`);
            window.scrollTo({top: 0, behavior: 'smooth'});
        } finally {
            setPendingAction(null);
        }
    }

    return (
        <div className="w-full max-w-5xl mx-auto px-4 py-10 flex flex-col gap-8">

            <div className="flex flex-col gap-2 border-b border-default-200 dark:border-white/5 pb-6">
                <div className="flex items-center gap-3 text-default-500 text-sm mb-1">
                    <ManagementBackLink tournament={tournamentName}/>
                    <span>/</span>
                    <span>{tournamentName}</span>
                </div>
                <h1 className="text-3xl font-black tracking-tight text-foreground flex items-center gap-3">
                    <EditIcon/>
                    {t("编辑赛事信息")}
                </h1>
                <p className="text-default-500">{t("修改比赛的基本设置、规则、介绍等元数据，可保存为草稿或直接发布。")}</p>
            </div>

            <TournamentInfoForm formData={formData} setFormData={setFormData} errMsg={errMsg}/>

            <Card
                variant="secondary"
                className="border border-default-200 bg-background/90 shadow-2xl backdrop-blur-md dark:border-white/10 dark:bg-zinc-900/90">
                <Card.Content className="flex flex-row items-center justify-between gap-4 px-6 py-4">

                    <div className="flex items-center gap-4">
                        <Button
                            variant="ghost"
                            onPress={() => router.back()}
                            className="font-medium text-default-500 hover:text-foreground"
                        >
                            {t("取消")}
                        </Button>
                        <div className="text-danger font-medium text-sm animate-pulse">
                            {errMsg && <span>⚠️ {t.feedback(errMsg)}</span>}
                        </div>
                    </div>

                    <DraftSaveActions
                        pendingAction={pendingAction}
                        canPublish={canPublish}
                        publishLabel={isApproved ? t("保存并发布") : t("保存并提交审核")}
                        onSave={() => handleUpdateTournament("save")}
                        onPublish={() => handleUpdateTournament("publish")}
                    />
                </Card.Content>
            </Card>
        </div>
    );
}
