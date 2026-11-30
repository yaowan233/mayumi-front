import english from "./en.json" with {type: "json"};
import {formatMessage} from "./format.ts";

export type Locale = "zh-CN" | "en";
export const localeCookie = "mayumi-locale";
export const parseLocale = (value?: string) => value === "en" ? "en" : "zh-CN";

const dictionary: Record<string, string> = english;

// Older API endpoints return formatted error text rather than a message key
// and arguments. Match its literal separators without interpreting user values.
const feedbackTemplates = Object.entries(english)
    .filter(([key]) => key.includes("{0}") && !/\}\{/.test(key))
    .map(([key, translation]) => ({parts: key.split(/\{\d+\}/), translation}))
    .sort((a, b) => b.parts.join("").length - a.parts.join("").length);

function feedbackMessage(message: string): string {
    if (!/\p{Script=Han}/u.test(message)) return message;
    const key = message.replace(/\s+/g, " ").trim();
    if (Object.hasOwn(dictionary, key)) return dictionary[key];
    for (const {parts, translation} of feedbackTemplates) {
        if (!key.startsWith(parts[0]) || !key.endsWith(parts[parts.length - 1])) continue;
        let start = parts[0].length;
        const values: string[] = [];
        for (let i = 1; i < parts.length; i++) {
            const end = i === parts.length - 1 ? key.length - parts[i].length : key.indexOf(parts[i], start);
            if (end < start) break;
            values.push(key.slice(start, end));
            start = end + parts[i].length;
        }
        if (values.length === parts.length - 1) return formatMessage(translation, ...values);
    }
    return message;
}

export function translator(locale: Locale) {
    function translate(message: string, ...values: unknown[]): string;
    function translate<T>(message: T): T;
    function translate(message: unknown, ...values: unknown[]) {
        if (typeof message !== "string") return message;
        const key = message.replace(/\s+/g, " ").trim();
        const translated = locale === "en" && Object.hasOwn(dictionary, key) ? dictionary[key] : message;
        return values.length ? formatMessage(translated, ...values) : translated;
    }
    return Object.assign(translate, {
        feedback: (message: string) => locale === "en" ? feedbackMessage(message) : message,
    });
}
