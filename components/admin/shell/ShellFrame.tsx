"use client";

import { useT } from "@/lib/i18n/client";
import { LangPill } from "@/components/admin/ui/LangPill";
import { usePath } from "@/lib/i18n/use-path";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/cn";
import type { StaffRole } from "@/lib/contracts/enums";
import type { Permission } from "@/lib/contracts/permissions";
import type { OrderingStatusDTO } from "@/lib/contracts/settings";
import { STAFF_ROLE_LABEL } from "@/lib/contracts/staff";
import { useOnHide } from "@/lib/use-on-hide";
import { IconBtn } from "@/components/admin/ui/Btn";
import { Avatar } from "@/components/admin/ui/Avatar";
import { BOTTOM_BAR_PRIORITY, NAV_GROUPS, isActive, navFor, type NavItem } from "./nav";
import { ServiceStrip } from "./ServiceStrip";

export interface ShellViewer {
  displayName: string;
  role: StaffRole;
  permissions: Permission[];
}

/** Dotted ring = the "dentelle" lace device, drawn with a border (no image asset). */
function BrandMark({ className }: { className?: string }) {
  return <Image src="/images/logo.png" alt="" width={36} height={36} className={cn("size-9 shrink-0 rounded-full", className)} />;
}

/**
 * Collapse preference, per device. "auto" = no choice made: the rail shows from 1024 to 1279 px (pure CSS,
 * see admin.css), the full sidebar from 1280 px. Server snapshot is "auto"/wide, so hydration never differs.
 */
const NAV_KEY = "ld_admin_nav";
type NavPref = "auto" | "compact" | "full";
const navListeners = new Set<() => void>();
function subscribeNav(cb: () => void) {
  navListeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    navListeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}
function readNav(): NavPref {
  try {
    const v = localStorage.getItem(NAV_KEY);
    return v === "compact" || v === "full" ? v : "auto";
  } catch {
    return "auto";
  }
}
function writeNav(v: NavPref) {
  try {
    localStorage.setItem(NAV_KEY, v);
  } catch {
    /* private mode: the choice lasts until reload */
  }
  navListeners.forEach((l) => l());
}
const WIDE = "(min-width: 1280px)";
function subscribeWide(cb: () => void) {
  const m = window.matchMedia(WIDE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}

function NavList({ items, pathname, onNavigate }: { items: NavItem[]; pathname: string; onNavigate?: () => void }) {
  const tr = useT();
  const groups = (Object.keys(NAV_GROUPS) as NavItem["group"][])
    .map((group) => ({ group, items: items.filter((i) => i.group === group) }))
    .filter((g) => g.items.length > 0);
  return (
    <nav aria-label={tr("Navigation de l'espace équipe")} className="space-y-3">
      {groups.map(({ group, items }, index) => (
        <div key={group}>
          <p className="adm-full-block mb-1 px-3 text-body-sm font-semibold text-inverse-primary/60">{tr(NAV_GROUPS[group])}</p>
          {index > 0 && <div aria-hidden className="adm-rail-flex mx-3 mb-2 h-px bg-primary-container" />}
          <ul className="space-y-0.5">
            {items.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-label={tr(item.label)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "adm-item adm-has-tip relative flex min-h-(--adm-ctl-h) items-center gap-2.5 rounded-lg text-label-lg font-bold transition-colors",
                      active ? "bg-primary-container/70 text-on-primary" : "text-inverse-primary hover:bg-primary-container/40 hover:text-on-primary",
                    )}
                  >
                    {active && <span aria-hidden className="absolute inset-y-2 start-0 w-1 rounded-e-full bg-secondary-container" />}
                    <Icon name={item.icon} size={20} fill={active} />
                    <span className="adm-full-block min-w-0 truncate">{tr(item.label)}</span>
                    <span aria-hidden className="adm-tip absolute start-[calc(100%+0.5rem)] top-1/2 -translate-y-1/2 rounded-md bg-inverse-surface px-2 py-1 text-body-sm font-semibold whitespace-nowrap text-inverse-on-surface shadow-float">
                      {tr(item.label)}
                    </span>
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
  const tr = useT();
  const action = "adm-item adm-has-tip relative flex min-h-(--adm-ctl-h) w-full items-center gap-2.5 rounded-lg text-start text-label-lg font-bold text-inverse-primary transition-colors hover:bg-primary-container/40 hover:text-on-primary";
  const tip = "adm-tip absolute start-[calc(100%+0.5rem)] top-1/2 -translate-y-1/2 rounded-md bg-inverse-surface px-2 py-1 text-body-sm font-semibold whitespace-nowrap text-inverse-on-surface shadow-float";
  return (
    <div className="space-y-0.5 border-t border-primary-container pt-3">
      <div className="adm-item adm-has-tip relative flex items-center gap-2.5 py-1.5">
        <Avatar name={viewer.displayName} id={viewer.displayName} size="sm" />
        <span className="adm-full-block min-w-0 leading-tight">
          <span className="block truncate text-label-lg font-bold text-on-primary">{viewer.displayName}</span>
          <span className="block text-body-sm text-inverse-primary">{tr(STAFF_ROLE_LABEL[viewer.role])}</span>
        </span>
        <span aria-hidden className={tip}>
          {viewer.displayName}
        </span>
      </div>
      <Link href="/" aria-label={tr("Voir la boutique")} className={action}>
        <Icon name="storefront" size={20} />
        <span className="adm-full-block">{tr("Voir la boutique")}</span>
        <span aria-hidden className={tip}>
          {tr("Voir la boutique")}
        </span>
      </Link>
      <button type="button" onClick={onSignOut} aria-label={tr("Se déconnecter")} className={action}>
        <Icon name="logout" size={20} />
        <span className="adm-full-block">{tr("Se déconnecter")}</span>
        <span aria-hidden className={tip}>
          {tr("Se déconnecter")}
        </span>
      </button>
    </div>
  );
}

/**
 * Admin chrome: fixed sidebar ≥ 1024 px; top bar + drawer below; bottom bar of the role's main screens on
 * phones. The sign-in page (`/admin/connexion`) renders without any of it. Role-aware via `viewer.permissions`.
 */
export function ShellFrame({ viewer, status, children }: { viewer: ShellViewer | null; status: OrderingStatusDTO | null; children: ReactNode }) {
  const tr = useT();
  const pathname = usePath();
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

  const pref = useSyncExternalStore(subscribeNav, readNav, (): NavPref => "auto");
  const wide = useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches, () => true);
  const compact = pref === "compact" || (pref === "auto" && !wide);
  const toggleNav = () => writeNav(compact ? "full" : "compact");
  // "[" collapses or expands the sidebar, unless the person is typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "[" || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target instanceof HTMLElement ? e.target : null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      writeNav(compact ? "full" : "compact");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [compact]);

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
      <div className="adm-shell" data-nav={pref}>
      <aside id="adm-sidebar" className="adm-sidebar fixed inset-y-0 start-0 z-30 w-(--adm-sidebar-w) bg-primary max-lg:hidden">
        <div className="adm-scroll flex h-full flex-col gap-4 px-3 py-4">
          <div className="adm-sidebar-head relative flex min-h-9 items-center">
            <Link href="/admin" aria-label={tr("La Dentelle, tableau de bord")} className="adm-brand absolute inset-y-0 start-0 end-11 flex min-w-0 items-center gap-2.5 rounded-lg py-0.5">
              <BrandMark />
              <span className="adm-full-block min-w-0 leading-tight">
                <span className="block truncate text-label-lg font-bold text-on-primary">{tr("La Dentelle")}</span>
                <span className="block truncate text-body-sm text-inverse-primary">{tr("Espace équipe")}</span>
              </span>
            </Link>
            <button
              type="button"
              onClick={toggleNav}
              aria-label={compact ? tr("Développer le menu") : tr("Réduire le menu")}
              aria-expanded={!compact}
              aria-controls="adm-sidebar"
              aria-keyshortcuts="["
              className="adm-has-tip relative grid size-9 shrink-0 place-items-center rounded-lg text-inverse-primary transition-colors hover:bg-primary-container/40 hover:text-on-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-primary"
            >
              <Icon name="left_panel_close" size={22} className="adm-full-flex adm-mirror" />
              <Icon name="left_panel_open" size={22} className="adm-rail-flex adm-mirror" />
              <span aria-hidden className="adm-tip absolute start-[calc(100%+0.5rem)] top-1/2 -translate-y-1/2 rounded-md bg-inverse-surface px-2 py-1 text-body-sm font-semibold whitespace-nowrap text-inverse-on-surface shadow-float">
                {compact ? tr("Développer le menu") : tr("Réduire le menu")}
              </span>
            </button>
          </div>
          {status && (
            <>
              <div className="adm-full-block">
                <ServiceStrip status={status} canPause={canPause} variant="sidebar" />
              </div>
              <div className="adm-rail-flex justify-center">
                <ServiceStrip status={status} canPause={canPause} variant="rail" />
              </div>
            </>
          )}
          <div className="flex-1">
            <NavList items={items} pathname={pathname} />
          </div>
          <div>
            <LangPill />
          </div>
          <UserBlock viewer={viewer} onSignOut={signOut} />
        </div>
      </aside>
      </div>

      {/* Portrait tablet and phone */}
      <header className="sticky top-0 z-30 flex h-(--adm-topbar-h) items-center gap-2 border-b border-outline-variant/60 bg-surface/95 px-3 backdrop-blur-sm lg:hidden">
        <IconBtn icon="menu" label={tr("Ouvrir le menu")} onClick={() => setDrawerOpen(true)} className="text-on-surface" />
        <Link href="/admin" className="flex min-w-0 items-center gap-2">
          <BrandMark className="size-8" />
          <span className="truncate text-label-lg font-bold text-on-surface">{tr("La Dentelle")}</span>
        </Link>
        <div className="ms-auto min-w-0">{status && <ServiceStrip status={status} canPause={canPause} variant="topbar" />}</div>
      </header>

      <dialog
        ref={drawer}
        className="adm-drawer lg:hidden"
        aria-label={tr("Menu de l'espace équipe")}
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
                <span className="text-label-lg font-bold text-on-primary">{tr("La Dentelle")}</span>
              </span>
              <button type="button" aria-label={tr("Fermer le menu")} onClick={() => setDrawerOpen(false)} className="grid min-h-(--adm-ctl-h) min-w-(--adm-ctl-h) place-items-center rounded-lg text-inverse-primary hover:bg-primary-container/50">
                <Icon name="close" size={22} />
              </button>
            </div>
            <div className="flex-1">
              <NavList items={items} pathname={pathname} onNavigate={() => setDrawerOpen(false)} />
            </div>
            <LangPill />
            <UserBlock viewer={viewer} onSignOut={signOut} />
          </div>
        )}
      </dialog>

      <div className="adm-shell" data-nav={pref}>
        <div className="adm-main-shell flex min-w-0 flex-1 flex-col lg:ps-(--adm-sidebar-w)">
          <main id="contenu" tabIndex={-1} className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-5 pb-[calc(var(--adm-bottombar-h)+1.5rem)] outline-none md:px-6 md:pb-10">
            {children}
          </main>
        </div>
      </div>

      {/* Phone: the role's main screens, then "Plus" for everything else */}
      <nav aria-label={tr("Accès rapide")} className="fixed inset-x-0 bottom-0 z-30 flex h-(--adm-bottombar-h) items-stretch border-t border-outline-variant/60 bg-surface-container-lowest pb-safe md:hidden">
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
              <span className="max-w-full truncate">{tr(item.label === "Tableau de bord" ? "Accueil" : item.label === "Disponibilité des plats" ? "Plats" : item.label)}</span>
            </Link>
          );
        })}
        <button type="button" onClick={() => setDrawerOpen(true)} className="flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-label-md font-bold text-on-surface-variant">
          <span className="grid h-7 w-14 place-items-center rounded-full">
            <Icon name="menu" size={22} />
          </span>
          {tr("Plus")}
        </button>
      </nav>
    </>
  );
}
