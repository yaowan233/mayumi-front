import type {TournamentMap} from "./mappool_import";

export const coverBatchSize = 50;

export function coverMapIds(maps: TournamentMap[], round?: string) {
    const ids = new Set<number>();
    for (const map of maps) {
        const id = Number(map.map_id);
        if (map.stage_name === round && Number.isSafeInteger(id) && id > 0) ids.add(id);
    }
    return [...ids].join(",");
}

export async function fetchCoverSets(key: string): Promise<Record<number, number>> {
    const ids = key.split(",").map(Number);
    const sets: Record<number, number> = {};
    for (let i = 0; i < ids.length; i += coverBatchSize) {
        try {
            const response = await fetch("/api/beatmap-preview/covers", {
                method: "POST",
                headers: {"Content-Type": "application/json"},
                body: JSON.stringify(ids.slice(i, i + coverBatchSize)),
            });
            if (response.ok) Object.assign(sets, await response.json());
        } catch {
            // Covers are optional. Keep successful batches available while editing.
        }
    }
    return sets;
}
