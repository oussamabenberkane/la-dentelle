import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { ResetScreen } from "@/components/auth/ResetScreen";
import { PageTransition } from "@/components/layout/PageTransition";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("Nouveau mot de passe"), robots: { index: false } };
}

export default function ResetPage() {
  return (
    <PageTransition>
      <Suspense fallback={<div className="min-h-dvh" aria-busy="true" />}>
        <ResetScreen />
      </Suspense>
    </PageTransition>
  );
}
