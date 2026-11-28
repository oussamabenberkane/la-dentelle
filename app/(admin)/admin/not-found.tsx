import { BtnLink } from "@/components/admin/ui/Btn";
import { EmptyState } from "@/components/admin/ui/States";

export default function AdminNotFound() {
  return (
    <EmptyState
      icon="search_off"
      title="Cet élément est introuvable"
      description="Il a peut-être été supprimé, ou le lien est incorrect."
      action={
        <BtnLink href="/admin" variant="primary" icon="home">
          Retour à l&apos;accueil
        </BtnLink>
      }
    />
  );
}
