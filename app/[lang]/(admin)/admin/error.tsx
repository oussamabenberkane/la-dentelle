"use client";

import { useT } from "@/lib/i18n/client";
import { useEffect } from "react";
import { Btn, BtnLink } from "@/components/admin/ui/Btn";
import { ErrorState } from "@/components/admin/ui/States";

export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const tr = useT();
  useEffect(() => {
    console.error("[admin]", error.digest ?? error.message);
  }, [error]);
  return (
    <ErrorState
      message={tr("Une erreur est survenue en lisant ces données. Vos modifications précédentes sont enregistrées. Réessayez, ou revenez à l'accueil.")}
      action={
        <>
          <Btn variant="primary" icon="refresh" onClick={reset}>
            {tr("Réessayer")}
          </Btn>
          <BtnLink href="/admin" variant="secondary">
            {tr("Retour à l'accueil")}
          </BtnLink>
        </>
      }
    />
  );
}
