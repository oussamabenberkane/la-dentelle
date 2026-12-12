"use client";

import type { ReactNode } from "react";
import { useT } from "@/lib/i18n/client";

/** A people directory's identity and primary action, with the useful count up front. */
export function DirectoryIntro({ title, description, count, countLabel, action }: {
  title: string;
  description: string;
  count: number;
  countLabel: string;
  action?: ReactNode;
}) {
  const tr = useT();
  return (
    <header className="adm-directory-intro mb-4">
      <div className="adm-directory-intro-copy">
        <h1>{tr(title)}</h1>
        <p>{tr(description)}</p>
        {action && <div className="adm-directory-intro-action">{action}</div>}
      </div>
      <div className="adm-directory-intro-count" aria-label={`${count} ${tr(countLabel)}`}>
        <strong className="tabular">{count}</strong>
        <span>{tr(countLabel)}</span>
      </div>
    </header>
  );
}
