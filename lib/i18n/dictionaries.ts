import type { Locale } from "./config";
import type { Dictionary } from "./translate";
import { ar } from "./ar";

const FRENCH: Dictionary = {};

export const dictionaryOf = (locale: Locale): Dictionary => (locale === "ar" ? ar : FRENCH);
