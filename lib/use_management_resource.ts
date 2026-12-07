"use client";

import {useContext, useState, type Dispatch, type SetStateAction} from "react";
import useSWR from "swr";
import CurrentUserContext from "@/app/user_context";

export function useManagementResource<T>(key: readonly string[] | null, load: (uid: number) => Promise<T>) {
    const uid = useContext(CurrentUserContext)?.currentUser?.uid;
    return useSWR(uid && key ? ["management", uid, ...key] as const : null, ([, userId]) => load(userId),
        {dedupingInterval: 0, revalidateOnFocus: false, shouldRetryOnError: false});
}

// Server snapshots may refresh while an editor is open. Only local edits take precedence.
interface EditorBuffer<T, Value> {
    value: Value;
    update: Dispatch<SetStateAction<T>>;
    finishEdit: (submitted: T) => void;
    mergeIntoEdit: (merge: (edit: T) => T) => void;
}

export function useEditBuffer<T extends object>(snapshot: T): EditorBuffer<T, T>;
export function useEditBuffer<T extends object>(snapshot: T | undefined): EditorBuffer<T, T | undefined>;
export function useEditBuffer<T extends object>(snapshot: T | undefined) {
    const [edit, setEdit] = useState<T>();
    const update = (change: SetStateAction<T>) => setEdit(previous => {
        const current = previous ?? snapshot;
        return typeof change === "function" ? current && change(current) : change;
    });
    const finishEdit = (submitted: T) => setEdit(previous => previous === submitted ? undefined : previous);
    const mergeIntoEdit = (merge: (edit: T) => T) => setEdit(previous => previous && merge(previous));
    return {value: edit ?? snapshot, update, finishEdit, mergeIntoEdit};
}
