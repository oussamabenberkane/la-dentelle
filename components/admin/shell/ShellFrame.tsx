"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/cn";
import type { StaffRole } from "@/lib/contracts/enums";
import type { Permission } from "@/lib/contracts/permissions";
import type { OrderingStatusDTO } from "@/lib/contracts/settings";
import { STAFF_ROLE_LABEL } from "@/lib/contracts/staff";
import { useOnHide } from "@/lib/use-on-hide";
import { IconBtn } from "@/components/admin/ui/Btn";
import { BOTTOM_BAR_PRIORITY, NAV_GROUPS, isActive, navFor, type NavItem } from "./nav";
import { ServiceStrip } from "./ServiceStrip";

export interface ShellViewer {
  displayName: string;
  role: StaffRole;
  permissions: Permission[];
}

/** Dotted ring = the "dentelle" lace device, drawn with a border (no image asset). */
function BrandMark({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-full border-2 border-dotted border-inverse-primary text-label-md font-bold text-on-primary", className)}>
      LD
    </span>
  );
}

function NavList({ items, pathname, onNavigate }: { items: NavItem[]; pathname: string; onNavigate?: () => void }) {
  const groups = (Object.keys(NAV_GROUPS) as NavItem["group"][])
    .map((group) => ({ group, items: items.filter((i) => i.group === group) }))
    .filter((g) => g.items.length > 0);
  return (
    <nav aria-label="Navigation de l'espace équipe" className="space-y-4">
      {groups.map(({ group, items }) => (
        <div key={group}>
          <p className="mb-1 px-3 text-label-md font-bold text-inverse-primary/80">{NAV_GROUPS[group]}</p>
          <ul className="space-y-0.5">
            {items.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-(--adm-ctl-h) items-center gap-2.5 rounded-lg px-3 text-label-lg font-bold transition-colors",
                      active ? "bg-primary-container text-on-primary" : "text-inverse-primary hover:bg-primary-container/50 hover:text-on-primary",
                    )}
                  >
                    <Icon name={item.icon} size={20} fill={active} />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function UserBlock({ viewer, onSignOut }: { viewer: ShellViewer; onSignOut: () => void }) {
  return (
    <div className="space-y-2 border-t border-primary-container pt-3">
      <div className="px-3">
        <p className="truncate text-label-lg font-bold text-on-primary">{viewer.displayName}</p>
        <p className="text-body-sm text-inverse-primary">{STAFF_ROLE_LABEL[viewer.role]}</p>
      </div>
      <Link href="/" className="flex min-h-(--adm-ctl-h) items-center gap-2.5 rounded-lg px-3 text-label-lg font-bold text-inverse-primary hover:bg-primary-container/50 hover:text-on-primary">
        <Icon name="storefront" size={20} />
        Voir la boutique
      </Link>
      <button type="button" onClick={onSignOut} className="flex min-h-(--adm-ctl-h) w-full items-center gap-2.5 rounded-lg px-3 text-left text-label-lg font-bold text-inverse-primary hover:bg-primary-container/50 hover:text-on-primary">
        <Icon name="logout" size={20} />
        Se déconnecter
      </button>
    </div>
  );
}

/**
 * Admin chrome: fixed sidebar ≥ 1024 px; top bar + drawer below; bottom bar of the role's main screens on
 * phones. The sign-in page (`/admin/connexion`) renders without any of it. Role-aware via `viewer.permissions`.
 */
export function ShellFrame({ viewer, status, children }: { viewer: ShellViewer | null; status: OrderingStatusDTO | null; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const drawer = useRef<HTMLDialogElement>(null);
  // The drawer is open for ONE pathname: navigating elsewhere closes it, with no effect needed.
  const [drawerFor, setDrawerFor] = useState<string | null>(null);
  const drawerOpen = drawerFor === pathname;
  const setDrawerOpen = (open: boolean) => setDrawerFor(open ? pathname : null);
  useOnHide(() => setDrawerFor(null));
  useEffect(() => {
    const d = drawer.current;
    if (!d) return;
    if (drawerOpen && !d.open) d.showModal();
    if (!drawerOpen && d.open) d.close();
  }, [drawerOpen]);

  // The service strip is computed on the server: re-read it every 5 minutes while the tab is visible.
  const showStrip = Boolean(viewer && status);
  useEffect(() => {
    if (!showStrip) return;
    const t = setInterval(() => {
      if (!document.hidden) router.refresh();
    }, 5 * 60_000);
    return () => clearInterval(t);
  }, [showStrip, router]);

  const bare = pathname === "/admin/connexion" || pathname.startsWith("/admin/connexion/");
  if (bare || !viewer) return <>{children}</>;

  const items = navFor(viewer.permissions);
  const canPause = viewer.permissions.includes("settings:write") || viewer.permissions.includes("orders:accept");
  const bottom = BOTTOM_BAR_PRIORITY.map((href) => items.find((i) => i.href === href)).filter((i): i is NavItem => Boolean(i)).slice(0, 4);

  const signOut = async () => {
    await authClient.signOut();
    router.replace("/admin/connexion");
    router.refresh();
  };

  return (
    <>
      {/* Desktop and landscape tablet */}
      <aside className="fixed inset-y-0 left-0 z-30 flex w-(--adm-sidebar-w) flex-col gap-4 overflow-y-auto bg-primary px-3 py-4 max-lg:hidden">
        <Link href="/admin" className="flex items-center gap-2.5 rounded-lg px-1 py-0.5">
          <BrandMark />
          <span className="leading-tight">
            <span className="block text-label-lg font-bold text-on-primary">La Dentelle</span>
            <span className="block text-body-sm text-inverse-primary">Espace équipe</span>
          </span>
        </Link>
        {status && <ServiceStrip status={status} canPause={canPause} variant="sidebar" />}
        <div className="flex-1">
          <NavList items={items} pathname={pathname} />
        </div>
        <UserBlock viewer={viewer} onSignOut={signOut} />
      </aside>

      {/* Portrait tablet and phone */}
      <header className="sticky top-0 z-30 flex h-(--adm-topbar-h) items-center gap-2 border-b border-outline-variant/60 bg-surface/95 px-3 backdrop-blur-sm lg:hidden">
        <IconBtn icon="menu" label="Ouvrir le menu" onClick={() => setDrawerOpen(true)} className="text-on-surface" />
        <Link href="/admin" className="flex min-w-0 items-center gap-2">
          <BrandMark className="size-8 bg-primary text-[11px]" />
          <span className="truncate text-label-lg font-bold text-on-surface">La Dentelle</span>
        </Link>
        <div className="ml-auto min-w-0">{status && <ServiceStrip status={status} canPause={canPause} variant="topbar" />}</div>
      </header>

      <dialog
        ref={drawer}
        className="adm-drawer lg:hidden"
        aria-label="Menu de l'espace équipe"
        onClose={() => setDrawerOpen(false)}
        onMouseDown={(e) => {
          if (e.target === drawer.current) setDrawerOpen(false);
        }}
      >
        {drawerOpen && (
          <div className="flex h-full flex-col gap-4 overflow-y-auto px-3 py-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2.5 px-1">
                <BrandMark />
                <span className="text-label-lg font-bold text-on-primary">La Dentelle</span>
              </span>
              <button type="button" aria-label="Fermer le menu" onClick={() => setDrawerOpen(false)} className="grid min-h-(--adm-ctl-h) min-w-(--adm-ctl-h) place-items-center rounded-lg text-inverse-primary hover:bg-primary-container/50">
                <Icon name="close" size={22} />
              </button>
            </div>
            <div className="flex-1">
              <NavList items={items} pathname={pathname} onNavigate={() => setDrawerOpen(false)} />
            </div>
            <UserBlock viewer={viewer} onSignOut={signOut} />
          </div>
        )}
      </dialog>

      <div className="flex min-w-0 flex-1 flex-col lg:pl-(--adm-sidebar-w)">
        <main id="contenu" tabIndex={-1} className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-5 pb-[calc(var(--adm-bottombar-h)+1.5rem)] outline-none md:px-6 md:pb-10">
          {children}
        </main>
      </div>

      {/* Phone: the role's main screens, then "Plus" for everything else */}
      <nav aria-label="Accès rapide" className="fixed inset-x-0 bottom-0 z-30 flex h-(--adm-bottombar-h) items-stretch border-t border-outline-variant/60 bg-surface-container-lowest pb-safe md:hidden">
        {bottom.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn("flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-label-md font-bold", active ? "text-primary" : "text-on-surface-variant")}
            >
              <span className={cn("grid h-7 w-14 place-items-center rounded-full", active && "bg-primary-fixed")}>
                <Icon name={item.icon} size={22} fill={active} />
              </span>
              <span className="max-w-full truncate">{item.label.replace("Tableau de bord", "Accueil").replace("Disponibilité des plats", "Plats")}</span>
            </Link>
          );
        })}
        <button type="button" onClick={() => setDrawerOpen(true)} className="flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-label-md font-bold text-on-surface-variant">
          <span className="grid h-7 w-14 place-items-center rounded-full">
            <Icon name="menu" size={22} />
          </span>
          Plus
        </button>
      </nav>
    </>
  );
}
