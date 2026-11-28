import { connection } from "next/server";
import type { ReactNode } from "react";
import { getViewer } from "@/lib/server/auth/dal";
import { getOrderingStatus } from "@/lib/server/settings/queries";
import type { OrderingStatusDTO } from "@/lib/contracts/settings";
import { ShellFrame, type ShellViewer } from "./ShellFrame";

/** Request-time clock (kept out of the render body: it runs after `connection()`). */
const currentTime = () => Date.now();

/**
 * Reads the viewer (display only, private cache) and the service state, then hands plain data to the
 * client chrome. Must be rendered under <Suspense> (cookies + clock are request-time data). The
 * authorization of each screen is NOT here: every page calls `pageGate` and every action `requireStaff`.
 */
export async function AdminShell({ children }: { children: ReactNode }) {
  const viewer = await getViewer();
  if (!viewer?.staff) return <ShellFrame viewer={null} status={null}>{children}</ShellFrame>;

  let status: OrderingStatusDTO | null = null;
  try {
    await connection();
    status = await getOrderingStatus(currentTime());
  } catch {
    status = null; // the shell stays usable if the settings read fails
  }

  const shellViewer: ShellViewer = {
    displayName: viewer.staff.displayName,
    role: viewer.staff.role,
    permissions: viewer.staff.permissions,
  };
  return (
    <ShellFrame viewer={shellViewer} status={status}>
      {children}
    </ShellFrame>
  );
}
