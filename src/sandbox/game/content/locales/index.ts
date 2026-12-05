import { createI18n } from "@engine/i18n";
import { EN } from "./en";
import { PL } from "./pl";

export const LOCALE_IDS = ["en", "pl"] as const;
export type LocaleID = (typeof LOCALE_IDS)[number];

export const i18n = createI18n<typeof EN, LocaleID>({ en: EN, pl: PL }, "en");
export const t = i18n.t;
export const tList = i18n.tList;
