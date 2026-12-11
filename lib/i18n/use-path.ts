"use client";

import { usePathname } from "next/navigation";
import { stripLocale } from "./config";

/** `usePathname` without the locale prefix the proxy adds, so server and client agree. */
export const usePath = () => stripLocale(usePathname());
