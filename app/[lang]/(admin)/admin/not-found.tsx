"use client";

import { useT } from "@/lib/i18n/client";
import { BtnLink } from "@/components/admin/ui/Btn";
import { EmptyState } from "@/components/admin/ui/States";

export default function AdminNotFound() {
  const tr = useT();
  return (
    <EmptyState
      icon="search_off"
      title={tr("Cet élément est introuvable")}
      description={tr("Il a peut-être été supprimé, ou le lien est incorrect.")}
      action={
        <BtnLink href="/admin" variant="primary" icon="home">
          {tr("Retour à l'accueil")}
        </BtnLink>
      }
    />
  );
}
