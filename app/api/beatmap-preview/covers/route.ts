import {loadBeatmapMetadata} from "../../../../lib/beatmap-metadata.ts";
import {coverBatchSize} from "../../../../lib/mappool-covers.ts";

export async function POST(request: Request) {
    const ids: unknown = await request.json().catch(() => null);
    if (!Array.isArray(ids) || !ids.length || ids.length > coverBatchSize ||
        !ids.every(id => Number.isSafeInteger(id) && id > 0)) {
        return Response.json({error: "无效的谱面 ID"}, {status: 400});
    }

    const metadata = await loadBeatmapMetadata(ids);
    return Response.json(Object.fromEntries(
        Array.from(metadata, ([id, map]) => [id, map.beatmapset_id]),
    ));
}
