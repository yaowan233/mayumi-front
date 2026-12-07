"use client";

import useSWR from "swr";
import {ApiRequestError} from "@/lib/client-api";
import {getAdminTournamentManagementInfo, getTournamentManagementInfo, isAdminUser} from "./tournament_management";

export function useManagedTournaments(uid?: number) {
    const {data, error, isLoading, mutate} = useSWR(
        uid ? ["managed-tournaments", uid] as const : null,
        async ([, userId]) => {
            const tournaments = isAdminUser(userId)
                ? await getAdminTournamentManagementInfo()
                : await getTournamentManagementInfo(userId);
            return tournaments.sort((a, b) => Date.parse(b.start_date ?? "1970-01-01") - Date.parse(a.start_date ?? "1970-01-01"));
        },
    );
    const denied = error instanceof ApiRequestError && [401, 403].includes(error.status);
    return {data: denied ? undefined : data, error, isLoading, mutate};
}
