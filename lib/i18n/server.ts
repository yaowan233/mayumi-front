import {cookies} from "next/headers";
import {cache} from "react";
import {localeCookie, parseLocale, translator} from "./messages";

export const getLocale = cache(async () => parseLocale((await cookies()).get(localeCookie)?.value));
export const getTranslations = async () => translator(await getLocale());
