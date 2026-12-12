"use client";

import { useT } from "@/lib/i18n/client";
import { LangPill } from "@/components/admin/ui/LangPill";
import { usePath } from "@/lib/i18n/use-path";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/cn";
import type { StaffRole } from "@/lib/contracts/enums";
import type { Permission } from "@/lib/contracts/permissions";
import type { OrderingStatusDTO } from "@/lib/contracts/settings";
import { STAFF_ROLE_LABEL } from "@/lib/contracts/staff";
import { useOnHide } from "@/lib/use-on-hide";
import { Avatar } from "@/components/admin/ui/Avatar";
import { BOTTOM_BAR_PRIORITY, NAV_GROUPS, isActive, navFor, type NavItem } from "./nav";
import { ServiceStrip } from "./ServiceStrip";

export interface ShellViewer {
  displayName: string;
  role: StaffRole;
  permissions: Permission[];
}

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

/**
 * Rail tooltips are `position: fixed` (a scrolling nav would clip absolute ones): when an item is hovered or
 * focused, store where its end edge and centre are, and the CSS places the tip from those two variables.
 */
function placeTip(e: React.SyntheticEvent) {
  const host = (e.target as HTMLElement).closest<HTMLElement>(".adm-has-tip");
  if (!host) return;
  const r = host.getBoundingClientRect();
  const rtl = getComputedStyle(host).direction === "rtl";
  host.style.setProperty("--tip-x", `${rtl ? r.left : r.right}px`);
  host.style.setProperty("--tip-y", `${r.top + r.height / 2}px`);
}

/** Short labels for the phone's bottom bar (five slots at 320 px). */
const SHORT_LABEL: Record<string, string> = { "Tableau de bord": "Accueil", "Disponibilité des plats": "Plats" };

function NavList({ items, pathname, onNavigate }: { items: NavItem[]; pathname: string; onNavigate?: () => void }) {
  const tr = useT();
  const groups = (Object.keys(NAV_GROUPS) as NavItem["group"][])
    .map((group) => ({ group, items: items.filter((i) => i.group === group) }))
    .filter((g) => g.items.length > 0);
  return (
    <nav aria-label={tr("Navigation de l'espace équipe")} className="space-y-5">
      {groups.map(({ group, items }, index) => (
        <div key={group}>
          {/* Group names only when there is more than one group (the courier sees a single list). */}
          {groups.length > 1 && <p className="adm-full-block mb-1.5 px-3 text-label-md font-semibold text-on-surface-variant">{tr(NAV_GROUPS[group])}</p>}
          {index > 0 && <div aria-hidden className="adm-rail-flex mx-auto mb-3 h-px w-8 bg-outline-variant" />}
          <ul className="space-y-0.5">
            {items.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className="adm-item adm-nav-link adm-has-tip relative flex min-h-10 items-center gap-3 rounded-full text-label-lg font-semibold"
                  >
                    <Icon name={item.icon} size={20} fill={active} className="shrink-0" />
                    <span className="adm-full-block min-w-0 truncate">{tr(item.label)}</span>
                    <span aria-hidden className="adm-tip">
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

/**
 * Account button: who is signed in, and a small menu (shop, sign out). The menu rises above the button in
 * the full sidebar and opens to the side of the rail. Escape, an outside click or navigating closes it.
 */
function AccountMenu({ viewer, onSignOut, rail }: { viewer: ShellViewer; onSignOut: () => void; rail?: boolean }) {
  const tr = useT();
  const pathname = usePath();
  const menuId = useId();
  const [openFor, setOpenFor] = useState<string | null>(null);
  const open = openFor === pathname;
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useOnHide(() => setOpenFor(null));

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpenFor(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpenFor(null);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    // Focus the first entry so keyboard users land inside the menu.
    root.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const moveFocus = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const entries = Array.from(root.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? []);
    const i = entries.indexOf(document.activeElement as HTMLElement);
    entries[(i + (e.key === "ArrowDown" ? 1 : -1) + entries.length) % entries.length]?.focus();
  };

  const entry = "flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-start text-label-lg font-semibold text-on-surface outline-none hover:bg-surface-container focus-visible:bg-surface-container";
  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={tr("Compte de {name}", { name: viewer.displayName })}
        onClick={() => setOpenFor(open ? null : pathname)}
        className={cn(
          "adm-item adm-has-tip relative flex min-h-12 w-full items-center gap-3 rounded-2xl text-start transition-colors",
          open ? "bg-(--adm-sage-hover)" : "hover:bg-(--adm-sage-hover)",
        )}
      >
        <Avatar name={viewer.displayName} id={viewer.displayName} size="sm" />
        <span className="adm-full-block min-w-0 flex-1 leading-tight">
          <span className="block truncate text-label-lg font-semibold text-on-surface">{viewer.displayName}</span>
          <span className="block truncate text-body-sm text-on-surface-variant">{tr(STAFF_ROLE_LABEL[viewer.role])}</span>
        </span>
        <Icon name="unfold_more" size={18} className="adm-full-block shrink-0 text-on-surface-variant" />
        <span aria-hidden className="adm-tip">
          {viewer.displayName}
        </span>
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={tr("Compte")}
          onKeyDown={moveFocus}
          className={cn("adm-popover absolute z-50 w-56 p-1.5", rail ? "start-[calc(100%+0.75rem)] bottom-0" : "inset-x-0 bottom-[calc(100%+0.5rem)] w-auto")}
        >
          <Link href="/" role="menuitem" className={entry} onClick={() => setOpenFor(null)}>
            <Icon name="storefront" size={20} className="text-on-surface-variant" />
            {tr("Voir la boutique")}
          </Link>
          <div aria-hidden className="mx-2 my-1 h-px bg-outline-variant" />
          <button type="button" role="menuitem" onClick={onSignOut} className={cn(entry, "text-error")}>
            <Icon name="logout" size={20} />
            {tr("Se déconnecter")}
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Admin chrome. ≥ 1024 px: a pale sage sidebar (full, or an icon rail on request and from 1024 to 1279 px).
 * Below: a top bar with a drawer, plus a bottom bar of the role's main screens on phones. The sign-in page
 * (`/admin/connexion`) renders without any of it. Role-aware via `viewer.permissions`.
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

  // The service state is computed on the server: re-read it every 5 minutes while the tab is visible.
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
        <aside id="adm-sidebar" aria-label={tr("Menu de l'espace équipe")} className="adm-sidebar fixed inset-y-0 start-0 z-30 w-(--adm-sidebar-w) max-lg:hidden" onPointerOver={placeTip} onFocus={placeTip}>
          <div className="flex h-full flex-col gap-4 px-3 pt-4 pb-3">
            <Link href="/admin" aria-label={tr("La Dentelle, tableau de bord")} className="adm-item flex min-h-11 items-center gap-2.5 rounded-2xl">
              <BrandMark />
              <span className="adm-full-block min-w-0 leading-none">
                <span className="adm-display block truncate text-[1.1875rem] font-semibold text-on-surface">{tr("La Dentelle")}</span>
                <span className="mt-1 block truncate text-body-sm text-on-surface-variant">{tr("Espace équipe")}</span>
              </span>
            </Link>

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

            {/* Only the list scrolls on short screens; brand, service and account stay in place. */}
            <div className="adm-scroll -mx-3 min-h-0 flex-1 px-3 py-1">
              <NavList items={items} pathname={pathname} />
            </div>

            <div className="shrink-0 space-y-2">
              <LangPill />
              <button
                type="button"
                onClick={toggleNav}
                aria-label={compact ? tr("Développer le menu") : tr("Réduire le menu")}
                aria-expanded={!compact}
                aria-controls="adm-sidebar"
                aria-keyshortcuts="["
                className="adm-item adm-nav-link adm-has-tip relative flex min-h-10 w-full items-center gap-3 rounded-full text-label-lg font-semibold"
              >
                <Icon name="left_panel_close" size={20} className="adm-full-flex adm-mirror shrink-0" />
                <Icon name="left_panel_open" size={20} className="adm-rail-flex adm-mirror shrink-0" />
                <span className="adm-full-block">{tr("Réduire le menu")}</span>
                <span aria-hidden className="adm-tip">
                  {compact ? tr("Développer le menu") : tr("Réduire le menu")}
                </span>
              </button>
              <div className="border-t border-outline-variant pt-2">
                <AccountMenu viewer={viewer} onSignOut={signOut} rail={compact} />
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Portrait tablet and phone */}
      <header className="sticky top-0 z-30 flex h-(--adm-topbar-h) items-center gap-1.5 border-b border-outline-variant bg-surface/90 ps-1.5 pe-3 backdrop-blur-md lg:hidden">
        <button
          type="button"
          aria-label={tr("Ouvrir le menu")}
          aria-expanded={drawerOpen}
          onClick={() => setDrawerOpen(true)}
          className="grid size-11 shrink-0 place-items-center rounded-full text-on-surface transition-colors hover:bg-surface-container-high"
        >
          <Icon name="menu" size={22} />
        </button>
        <Link href="/admin" className="flex min-w-0 items-center gap-2 rounded-full pe-1">
          <BrandMark className="size-8" />
          <span className="adm-display truncate text-[1.0625rem] font-semibold text-on-surface max-[359px]:sr-only">{tr("La Dentelle")}</span>
        </Link>
        <div className="ms-auto flex min-w-0 justify-end">{status && <ServiceStrip status={status} canPause={canPause} variant="topbar" />}</div>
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
          // The list scrolls and the footer stays visible; on very short screens (landscape phone) the
          // list keeps a minimum height and the whole drawer scrolls instead.
          <div className="flex h-full flex-col gap-4 overflow-y-auto px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <div className="flex shrink-0 items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2.5 ps-1">
                <BrandMark />
                <span className="adm-display truncate text-[1.1875rem] font-semibold">{tr("La Dentelle")}</span>
              </span>
              <button
                type="button"
                aria-label={tr("Fermer le menu")}
                onClick={() => setDrawerOpen(false)}
                className="grid size-11 shrink-0 place-items-center rounded-full text-on-surface-variant transition-colors hover:bg-(--adm-sage-hover) hover:text-on-surface"
              >
                <Icon name="close" size={22} />
              </button>
            </div>
            {status && (
              <div className="shrink-0">
                <ServiceStrip status={status} canPause={canPause} variant="sidebar" />
              </div>
            )}
            <div className="-mx-3 min-h-40 flex-1 overflow-y-auto px-3 py-1">
              <NavList items={items} pathname={pathname} onNavigate={() => setDrawerOpen(false)} />
            </div>
            <div className="shrink-0 space-y-2">
              <LangPill />
              <div className="border-t border-outline-variant pt-2">
                <AccountMenu viewer={viewer} onSignOut={signOut} />
              </div>
            </div>
          </div>
        )}
      </dialog>

      <div className="adm-shell" data-nav={pref}>
        <div className="adm-main-shell flex min-w-0 flex-1 flex-col lg:ps-(--adm-sidebar-w)">
          <main
            id="contenu"
            tabIndex={-1}
            className="mx-auto w-full max-w-[1320px] flex-1 px-3.5 pt-5 pb-[calc(var(--adm-bottombar-h)+1.5rem+env(safe-area-inset-bottom))] outline-none min-[400px]:px-4 sm:px-6 md:pb-10 lg:px-8 lg:pt-8"
          >
            {children}
          </main>
        </div>
      </div>

      {/* Phone: the role's main screens, then "Plus" for everything else */}
      {/* Same floating pill as the storefront tab bar: icon only, accessible names. */}
      <nav aria-label={tr("Accès rapide")} className="pointer-events-none fixed inset-x-0 bottom-0 z-30 pb-[env(safe-area-inset-bottom)] md:hidden">
        <div className="flex items-center justify-center px-margin pb-4">
          <div className="pointer-events-auto flex h-16 w-full max-w-sm items-center justify-around rounded-full bg-surface-container-lowest/90 px-2 shadow-float backdrop-blur-xl">
            {bottom.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-label={tr(SHORT_LABEL[item.label] ?? item.label)}
                  aria-current={active ? "page" : undefined}
                  className={cn("relative grid size-12 place-items-center rounded-full transition-colors", active ? "text-on-primary" : "text-on-surface-variant hover:text-primary")}
                >
                  {active && <motion.span layoutId="adm-tab-active" className="absolute inset-0 rounded-full bg-primary shadow-md shadow-primary/20" transition={{ type: "spring", stiffness: 500, damping: 36 }} />}
                  <Icon name={item.icon} fill={active} className="relative" />
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={tr("Plus")}
              aria-expanded={drawerOpen}
              className="relative grid size-12 place-items-center rounded-full text-on-surface-variant transition-colors hover:text-primary"
            >
              <Icon name="menu" className="relative" />
            </button>
          </div>
        </div>
      </nav>
    </>
  );
}
