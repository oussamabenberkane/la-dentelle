import type { Metadata } from "next";
import { pageGate } from "@/components/admin/guard";
import { SettingsView } from "@/components/admin/views/SettingsView";
import { getAdminSettings } from "@/lib/server/settings/admin-queries";

export const metadata: Metadata = { title: "Réglages" };

export default async function SettingsPage() {
  const gate = await pageGate("settings:write", "/admin/reglages");
  if (!gate.ok) return gate.element;
  return <SettingsView settings={await getAdminSettings()} />;
}
