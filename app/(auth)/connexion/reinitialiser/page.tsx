import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetScreen } from "@/components/auth/ResetScreen";
import { PageTransition } from "@/components/layout/PageTransition";

export const metadata: Metadata = { title: "Nouveau mot de passe", robots: { index: false } };

export default function ResetPage() {
  return (
    <PageTransition>
      <Suspense fallback={<div className="min-h-dvh" aria-busy="true" />}>
        <ResetScreen />
      </Suspense>
    </PageTransition>
  );
}
