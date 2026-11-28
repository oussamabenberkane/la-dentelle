import type { Metadata } from "next";
import { pageGate } from "@/components/admin/guard";
import { StaffView } from "@/components/admin/views/StaffView";
import { listStaff } from "@/lib/server/account/staff-queries";

export const metadata: Metadata = { title: "Équipe" };

export default async function StaffPage() {
  const gate = await pageGate("staff:manage", "/admin/equipe");
  if (!gate.ok) return gate.element;
  return <StaffView staff={await listStaff()} currentId={gate.viewer.staff.id} />;
}
