import type { Metadata } from "next";
import { pageGate } from "@/components/admin/guard";
import { ZonesView } from "@/components/admin/views/ZonesView";
import { can } from "@/lib/server/auth/dal";
import { getAdminSettings } from "@/lib/server/settings/admin-queries";
import { getAdminZones } from "@/lib/server/zones/admin-queries";

export const metadata: Metadata = { title: "Zones de livraison" };

export default async function ZonesPage() {
  const gate = await pageGate("zones:write", "/admin/zones");
  if (!gate.ok) return gate.element;
  const zones = await getAdminZones();
  // The free-delivery threshold belongs to settings: shown only to roles that may change it.
  const threshold = can(gate.viewer, "settings:write") ? (await getAdminSettings()).freeDeliveryThreshold : null;
  return <ZonesView zones={zones} threshold={threshold} />;
}
