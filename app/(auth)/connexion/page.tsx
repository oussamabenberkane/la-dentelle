import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { AuthScreen } from "@/components/auth/AuthScreen";
import { isGoogleSignInEnabled } from "@/lib/server/auth/providers";
import { PageTransition } from "@/components/layout/PageTransition";

export const metadata: Metadata = {
  title: "Connexion",
  description: "Connectez-vous à votre espace gourmet La Dentelle pour commander et suivre vos livraisons à Alger.",
};

/** Reads the environment at request time so the Google button follows the deployed credentials. */
async function Screen() {
  await connection();
  return <AuthScreen googleEnabled={isGoogleSignInEnabled()} />;
}

export default function ConnexionPage() {
  return (
    <PageTransition>
      <Suspense fallback={<div className="min-h-dvh" aria-busy="true" />}>
        <Screen />
      </Suspense>
    </PageTransition>
  );
}
