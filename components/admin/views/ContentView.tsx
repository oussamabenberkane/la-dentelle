"use client";

import { useT } from "@/lib/i18n/client";
import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { saveHeroSlides, saveHomeSections, saveRibbon } from "@/app/actions/admin/content";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import type { Tone } from "@/lib/contracts/enums";
import type { HeroSlideDTO, HomeContentDTO, HomeSectionDTO } from "@/lib/contracts/content";
import { Btn, IconBtn } from "@/components/admin/ui/Btn";
import { FormError, InputField, SelectField, TextAreaField } from "@/components/admin/ui/Fields";
import { ImageUploader } from "@/components/admin/ui/ImageUploader";
import { PageHeader, Panel } from "@/components/admin/ui/Layout";
import { IconPicker, TonePicker } from "@/components/admin/ui/Pickers";
import { SaveBar } from "@/components/admin/ui/SaveBar";
import { EmptyState } from "@/components/admin/ui/States";
import { Badge } from "@/components/admin/ui/StatusBadge";
import { Switch } from "@/components/admin/ui/Switch";
import { TONE_STYLE } from "@/components/admin/ui/tones";
import { useAdminAction } from "@/components/admin/ui/use-admin-action";
import { slugify } from "./slugify";

interface ProductChoice {
  slug: string;
  name: string;
}

type TabId = "ribbon" | "hero" | "sections";

export function ContentView({ content, products }: { content: HomeContentDTO; products: ProductChoice[] }) {
  const tr = useT();
  const [tab, setTab] = useState<TabId>("ribbon");
  const [dirty, setDirty] = useState<Record<TabId, boolean>>({ ribbon: false, hero: false, sections: false });
  const setTabDirty = (id: TabId) => (v: boolean) => setDirty((d) => (d[id] === v ? d : { ...d, [id]: v }));
  const tabs: { id: TabId; label: string; icon: string; count?: number }[] = [
    { id: "ribbon", label: tr("Bandeau d'offre"), icon: "campaign" },
    { id: "hero", label: tr("Diaporama"), icon: "view_carousel", count: content.heroSlides.length },
    { id: "sections", label: tr("Sections de plats"), icon: "restaurant_menu", count: content.sections.length },
  ];
  // All three panels stay mounted so unsaved edits survive a tab switch; only the active one is shown.
  return (
    <>
      <PageHeader title={tr("Contenu de l'accueil")} />
      <div role="tablist" aria-label={tr("Blocs de l'accueil")} className="mb-4 flex gap-0.5 border-b border-outline-variant/60 sm:gap-1">
        {tabs.map((t) => {
          const on = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={on}
              aria-controls={`panel-${t.id}`}
              onClick={() => setTab(t.id)}
              className={cn(
                "relative -mb-px flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 border-b-2 px-1 text-center text-label-md font-bold leading-tight touch-manipulation sm:min-h-11 sm:flex-none sm:flex-row sm:gap-2 sm:px-3 sm:text-label-lg",
                on ? "border-primary text-primary" : "border-transparent text-on-surface-variant hover:text-on-surface",
              )}
            >
              <Icon name={t.icon} size={20} />
              <span className="min-w-0 sm:whitespace-nowrap">{t.label}</span>
              {t.count !== undefined && <span className="tabular hidden rounded-full bg-surface-container px-1.5 text-label-md text-on-surface-variant sm:inline">{t.count}</span>}
              {dirty[t.id] && (
                <>
                  <span aria-hidden className="absolute end-1 top-1 size-2 rounded-full bg-secondary sm:static" />
                  <span className="sr-only">{tr("Modifications non enregistrées")}</span>
                </>
              )}
            </button>
          );
        })}
      </div>
      <div id="panel-ribbon" role="tabpanel" aria-labelledby="tab-ribbon" hidden={tab !== "ribbon"}>
        <RibbonPanel ribbon={content.ribbon} onDirty={setTabDirty("ribbon")} />
      </div>
      <div id="panel-hero" role="tabpanel" aria-labelledby="tab-hero" hidden={tab !== "hero"}>
        <HeroPanel slides={content.heroSlides} onDirty={setTabDirty("hero")} />
      </div>
      <div id="panel-sections" role="tabpanel" aria-labelledby="tab-sections" hidden={tab !== "sections"}>
        <SectionsPanel sections={content.sections} products={products} onDirty={setTabDirty("sections")} />
      </div>
    </>
  );
}

function useReportDirty(dirty: boolean, onDirty: (v: boolean) => void) {
  useEffect(() => onDirty(dirty), [dirty, onDirty]);
}

function RibbonPanel({ ribbon, onDirty }: { ribbon: HomeContentDTO["ribbon"]; onDirty: (v: boolean) => void }) {
  const tr = useT();
  const initial = useMemo(() => ({ tag: ribbon?.tag ?? "", text: ribbon?.text ?? "", active: ribbon?.active ?? false }), [ribbon]);
  const [f, setF] = useState(initial);
  const a = useAdminAction();
  const dirty = JSON.stringify(f) !== JSON.stringify(initial);
  useReportDirty(dirty, onDirty);
  return (
    <Panel title={tr("Bandeau d'offre")}>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[12rem_1fr]">
        <InputField label={tr("Étiquette")} value={f.tag} maxLength={30} placeholder={tr("Nouveau")} error={a.fieldErrors.tag} onChange={(e) => setF({ ...f, tag: e.target.value })} />
        <InputField label={tr("Texte")} required value={f.text} maxLength={200} hint={`${f.text.length}/200`} error={a.fieldErrors.text} onChange={(e) => setF({ ...f, text: e.target.value })} />
      </div>
      <Switch className="mt-4 max-w-md" checked={f.active} onChange={(v) => setF({ ...f, active: v })} label={tr("Afficher le bandeau")} description={f.active ? tr("Visible sur l'accueil.") : tr("Masqué.")} />
      <div className="mt-5">
        <p className="mb-1.5 text-label-md font-bold text-on-surface">{tr("Aperçu sur l'accueil")}</p>
        <div className={cn("flex items-center justify-center gap-2 rounded-lg bg-secondary-container px-3 py-2 text-body-sm text-on-secondary-fixed", !f.active && "opacity-50")}>
          {f.tag && <span className="rounded-full bg-secondary px-2 text-label-md font-bold text-on-secondary">{f.tag}</span>}
          <span className="font-bold">{f.text || tr("Votre texte apparaît ici.")}</span>
        </div>
        {!f.active && <p className="mt-1 text-body-sm text-on-surface-variant">{tr("Le bandeau est masqué : les visiteurs ne le voient pas.")}</p>}
      </div>
      <SaveBar inPanel dirty={dirty} pending={a.pending} done={a.done} error={a.formError} onSave={() => a.run(() => saveRibbon(f), { done: "Enregistré" })} onReset={() => setF(initial)} />
    </Panel>
  );
}

// ---------------------------------------------------------------- hero slides

interface SlideForm {
  k: number;
  id?: string;
  image: string | null;
  alt: string;
  badgeLabel: string;
  badgeTone: Tone;
  badgeIcon: string | null;
  title: string;
  titleAr: string;
  ctaLabelAr: string;
  text: string;
  ctaLabel: string;
  ctaHref: string;
  cta2Label: string;
  cta2Href: string;
  noteLabel: string;
  active: boolean;
}

const fromSlide = (s: HeroSlideDTO, k: number): SlideForm => ({
  k,
  id: s.id,
  image: s.image,
  alt: s.alt,
  badgeLabel: s.badge.label,
  badgeTone: s.badge.tone,
  badgeIcon: s.badge.icon ?? null,
  title: s.title,
  titleAr: s.titleAr,
  ctaLabelAr: s.ctaLabelAr,
  text: s.text,
  ctaLabel: s.cta.label,
  ctaHref: s.cta.href,
  cta2Label: s.secondaryCta?.label ?? "",
  cta2Href: s.secondaryCta?.href ?? "",
  noteLabel: s.note?.label ?? "",
  active: s.active,
});

const blankSlide = (k: number): SlideForm => ({ k, image: null, alt: "", badgeLabel: "", badgeTone: "secondary", badgeIcon: null, title: "", titleAr: "", ctaLabelAr: "اطلب الآن", text: "", ctaLabel: "Commander", ctaHref: "/menu", cta2Label: "", cta2Href: "", noteLabel: "", active: true });

function HeroPanel({ slides, onDirty }: { slides: HeroSlideDTO[]; onDirty: (v: boolean) => void }) {
  const tr = useT();
  const counter = useRef(slides.length);
  const initial = useMemo(() => slides.map((s, i) => fromSlide(s, i)), [slides]);
  const [list, setList] = useState(initial);
  const [open, setOpen] = useState<number | null>(null);
  const [advOpen, setAdvOpen] = useState<number[]>([]);
  const a = useAdminAction();
  const strip = (l: SlideForm[]) => JSON.stringify(l.map(({ k, ...r }) => (void k, r)));
  const dirty = strip(list) !== strip(initial);
  useReportDirty(dirty, onDirty);
  const patch = (k: number, p: Partial<SlideForm>) => setList((l) => l.map((s) => (s.k === k ? { ...s, ...p } : s)));
  const move = (i: number, d: -1 | 1) =>
    setList((l) => {
      const n = [...l];
      const j = i + d;
      if (j < 0 || j >= n.length) return l;
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });

  const save = () =>
    a.run(
      () =>
        saveHeroSlides(
          list.map((s) => ({
            ...(s.id ? { id: s.id } : {}),
            image: s.image ?? "",
            alt: s.alt,
            badge: { label: s.badgeLabel, tone: s.badgeTone, ...(s.badgeIcon ? { icon: s.badgeIcon } : {}) },
            title: s.title,
            titleAr: s.titleAr,
            ctaLabelAr: s.ctaLabelAr,
            text: s.text,
            cta: { label: s.ctaLabel, href: s.ctaHref },
            ...(s.cta2Label || s.cta2Href ? { secondaryCta: { label: s.cta2Label, href: s.cta2Href } } : {}),
            ...(s.noteLabel ? { note: { label: s.noteLabel } } : {}),
            active: s.active,
          })),
        ),
      { done: "Enregistré" },
    );

  return (
    <Panel
      title={`${tr("Diaporama d'en-tête")} (${list.length}/8)`}
      actions={
        list.length < 8 && (
          <Btn
            size="sm"
            variant="primary"
            icon="add"
            onClick={() => {
              const k = counter.current++ + 1000;
              setList((l) => [...l, blankSlide(k)]);
              setOpen(k);
            }}
          >
            {tr("Ajouter une diapositive")}
          </Btn>
        )
      }
    >
      {list.length === 0 ? (
        <EmptyState icon="view_carousel" title={tr("Aucune diapositive")} description={tr("L'accueil n'affiche pas de diaporama tant qu'aucune diapositive n'est active.")} />
      ) : (
        <ol className="space-y-2">
          {list.map((s, i) => {
            const isOpen = open === s.k;
            const err = (key: string) => a.fieldErrors[`${i}.${key}`] ?? null;
            const advErr = ["badge.tone", "badge.icon", "note.label", "secondaryCta.label", "secondaryCta.href"].some((key) => err(key));
            const adv = advOpen.includes(s.k) || advErr || !!s.noteLabel || !!s.cta2Label || s.badgeTone !== "secondary" || !!s.badgeIcon;
            return (
              <li key={s.k} className="rounded-lg border border-outline-variant/60">
                <div className="flex items-center gap-2 px-2 py-1.5">
                  <span className="relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-md bg-surface-container text-primary">
                    {s.image ? <Image src={s.image} alt="" fill sizes="48px" className="object-cover" /> : <Icon name="add_photo_alternate" size={22} />}
                  </span>
                  <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : s.k)} className="min-w-0 flex-1 rounded-md py-1 text-start">
                    <span className="block truncate text-body-sm font-bold text-on-surface">{s.title || "Nouvelle diapositive"}</span>
                    <span className="block text-body-sm text-on-surface-variant">{s.active ? tr("Affichée") : tr("Masquée")}</span>
                  </button>
                  {Object.keys(a.fieldErrors).some((key) => key.startsWith(`${i}.`)) && <Badge tone="danger" icon="error">{tr("À corriger")}</Badge>}
                  <IconBtn icon={s.active ? "visibility" : "visibility_off"} label={s.active ? tr("Masquer la diapositive {v0}", { v0: i + 1 }) : tr("Afficher la diapositive {v0}", { v0: i + 1 })} onClick={() => patch(s.k, { active: !s.active })} />
                  <IconBtn icon="arrow_upward" label={tr("Monter la diapositive {v0}", { v0: i + 1 })} disabled={i === 0} onClick={() => move(i, -1)} />
                  <IconBtn icon="arrow_downward" label={tr("Descendre la diapositive {v0}", { v0: i + 1 })} disabled={i === list.length - 1} onClick={() => move(i, 1)} />
                  <IconBtn icon={isOpen ? "expand_less" : "expand_more"} label={isOpen ? tr("Replier") : tr("Modifier")} onClick={() => setOpen(isOpen ? null : s.k)} />
                </div>
                {isOpen && (
                  <div className="grid grid-cols-1 gap-5 border-t border-outline-variant/50 p-4 lg:grid-cols-[18rem_1fr]">
                    <div className="space-y-4">
                      <ImageUploader label={tr("Photo")} folder="hero" value={s.image} onChange={(url) => patch(s.k, { image: url })} alt={s.alt} onAltChange={(alt) => patch(s.k, { alt })} altError={err("alt")} error={err("image")} aspect="aspect-[16/9]" sizes="288px" />
                      <SlidePreview s={s} />
                    </div>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <InputField label={tr("Titre")} required value={s.title} maxLength={120} error={err("title")} onChange={(e) => patch(s.k, { title: e.target.value })} />
                      <InputField label={tr("Titre en arabe")} dir="rtl" lang="ar" value={s.titleAr} maxLength={120} error={err("titleAr")} onChange={(e) => patch(s.k, { titleAr: e.target.value })} />
                      <TextAreaField label={tr("Texte")} required rows={2} value={s.text} maxLength={300} hint={`${s.text.length}/300`} error={err("text")} onChange={(e) => patch(s.k, { text: e.target.value })} containerClassName="md:col-span-2" />
                      <InputField label={tr("Bouton principal")} required value={s.ctaLabel} maxLength={40} error={err("cta.label")} onChange={(e) => patch(s.k, { ctaLabel: e.target.value })} />
                      <InputField label={tr("Bouton en arabe")} dir="rtl" lang="ar" value={s.ctaLabelAr} maxLength={40} error={err("ctaLabelAr")} onChange={(e) => patch(s.k, { ctaLabelAr: e.target.value })} />
                      <InputField label={tr("Lien du bouton principal")} required value={s.ctaHref} error={err("cta.href")} hint={tr("Chemin de la boutique (/menu) ou adresse https.")} onChange={(e) => patch(s.k, { ctaHref: e.target.value })} containerClassName="md:col-span-2" />
                      <InputField label={tr("Badge")} required value={s.badgeLabel} maxLength={40} error={err("badge.label")} onChange={(e) => patch(s.k, { badgeLabel: e.target.value })} containerClassName="md:col-span-2" />
                      <div className="md:col-span-2">
                        <Btn
                          size="sm"
                          variant="ghost"
                          icon={adv ? "expand_less" : "tune"}
                          aria-expanded={adv}
                          onClick={() => setAdvOpen((o) => (adv ? o.filter((x) => x !== s.k) : [...o, s.k]))}
                        >
                          {tr("Options avancées")}
                        </Btn>
                        <p className="text-body-sm text-on-surface-variant">{tr("Couleur et icône du badge, note, bouton secondaire.")}</p>
                      </div>
                      {adv && (
                        <>
                          <div className="md:col-span-2">
                            <TonePicker label={tr("Couleur du badge")} value={s.badgeTone} onChange={(t) => patch(s.k, { badgeTone: t })} />
                          </div>
                          <div className="md:col-span-2">
                            <IconPicker label={tr("Icône du badge")} allowNone value={s.badgeIcon} onChange={(v) => patch(s.k, { badgeIcon: v })} />
                          </div>
                          <InputField label={tr("Note (facultative)")} value={s.noteLabel} maxLength={60} error={err("note.label")} onChange={(e) => patch(s.k, { noteLabel: e.target.value })} containerClassName="md:col-span-2" />
                          <InputField label={tr("Bouton secondaire (facultatif)")} value={s.cta2Label} maxLength={40} error={err("secondaryCta.label")} onChange={(e) => patch(s.k, { cta2Label: e.target.value })} />
                          <InputField label={tr("Lien du bouton secondaire")} value={s.cta2Href} error={err("secondaryCta.href")} onChange={(e) => patch(s.k, { cta2Href: e.target.value })} />
                        </>
                      )}
                      <Switch className="md:col-span-2" checked={s.active} onChange={(v) => patch(s.k, { active: v })} label={tr("Afficher cette diapositive")} />
                      <div className="md:col-span-2">
                        <Btn variant="danger" size="sm" icon="delete" onClick={() => { setList((l) => l.filter((x) => x.k !== s.k)); setOpen(null); }}>
                          {tr("Supprimer la diapositive")}
                        </Btn>
                      </div>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
      <SaveBar inPanel dirty={dirty} pending={a.pending} done={a.done} error={a.formError} onSave={save} onReset={() => setList(initial)} />
    </Panel>
  );
}

/** Desktop (wide) and phone (tall) crops of the slide, as the storefront frames it. */
function SlidePreview({ s }: { s: SlideForm }) {
  const tone = TONE_STYLE[s.badgeTone];
  const frame = (cls: string, label: string) => (
    <figure>
      <div className={cn("relative overflow-hidden rounded-lg bg-surface-container", cls)}>
        {s.image && <Image src={s.image} alt="" fill sizes="288px" className="object-cover" />}
        <div className="absolute inset-0 flex flex-col justify-end bg-inverse-surface/55 p-2.5 text-inverse-on-surface">
          {s.badgeLabel && <span className={cn("mb-1 w-fit rounded-full px-2 text-label-md font-bold", tone.chip)}>{s.badgeLabel}</span>}
          <span className="line-clamp-2 text-label-lg font-bold">{s.title || "Titre"}</span>
        </div>
      </div>
      <figcaption className="mt-1 text-body-sm text-on-surface-variant">{label}</figcaption>
    </figure>
  );
  return (
    <div className="grid grid-cols-[2fr_1fr] gap-3">
      {frame("aspect-[21/9]", "Ordinateur")}
      {frame("aspect-[3/4]", "Téléphone")}
    </div>
  );
}

// ---------------------------------------------------------------- home sections

interface SectionForm {
  k: number;
  isNew: boolean;
  key: string;
  kickerLabel: string;
  kickerTone: Tone;
  metaText: string;
  title: string;
  titleAr: string;
  text: string;
  asideText: string;
  asideHref: string;
  productSlugs: string[];
  active: boolean;
}

const fromSection = (s: HomeSectionDTO, k: number): SectionForm => ({
  k,
  isNew: false,
  key: s.key,
  kickerLabel: s.kicker.label,
  kickerTone: s.kicker.tone,
  metaText: s.meta?.text ?? "",
  title: s.title,
  titleAr: s.titleAr,
  text: s.text,
  asideText: s.aside?.text ?? "",
  asideHref: s.aside?.href ?? "",
  productSlugs: s.productSlugs,
  active: s.active,
});

function SectionsPanel({ sections, products, onDirty }: { sections: HomeSectionDTO[]; products: ProductChoice[]; onDirty: (v: boolean) => void }) {
  const tr = useT();
  const counter = useRef(2000);
  const initial = useMemo(() => sections.map((s, i) => fromSection(s, i)), [sections]);
  const [list, setList] = useState(initial);
  const [open, setOpen] = useState<number | null>(null);
  const a = useAdminAction();
  const strip = (l: SectionForm[]) => JSON.stringify(l.map(({ k, ...r }) => (void k, r)));
  const dirty = strip(list) !== strip(initial);
  useReportDirty(dirty, onDirty);
  const names = useMemo(() => new Map(products.map((p) => [p.slug, p.name])), [products]);
  const patch = (k: number, p: Partial<SectionForm>) => setList((l) => l.map((s) => (s.k === k ? { ...s, ...p } : s)));
  const move = (i: number, d: -1 | 1) =>
    setList((l) => {
      const n = [...l];
      const j = i + d;
      if (j < 0 || j >= n.length) return l;
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });

  const save = () =>
    a.run(
      () =>
        saveHomeSections(
          list.map((s) => ({
            key: s.key,
            kicker: { label: s.kickerLabel, tone: s.kickerTone },
            ...(s.metaText ? { meta: { text: s.metaText } } : {}),
            title: s.title,
            titleAr: s.titleAr,
            text: s.text,
            ...(s.asideText ? { aside: { text: s.asideText, ...(s.asideHref ? { href: s.asideHref } : {}) } } : {}),
            productSlugs: s.productSlugs,
            active: s.active,
          })),
        ),
      { done: "Enregistré" },
    );

  return (
    <Panel
      title={`${tr("Sections de plats")} (${list.length}/6)`}
      actions={
        list.length < 6 && (
          <Btn
            size="sm"
            variant="primary"
            icon="add"
            onClick={() => {
              const k = counter.current++;
              setList((l) => [...l, { k, isNew: true, key: "", kickerLabel: "", kickerTone: "secondary", metaText: "", title: "", titleAr: "", text: "", asideText: "", asideHref: "", productSlugs: [], active: true }]);
              setOpen(k);
            }}
          >
            {tr("Ajouter une section")}
          </Btn>
        )
      }
    >
      {list.length === 0 ? (
        <EmptyState icon="view_carousel" title={tr("Aucune section")} description={tr("Ajoutez une section pour mettre des plats en avant sur l'accueil.")} />
      ) : (
        <ol className="space-y-2">
          {list.map((s, i) => {
            const isOpen = open === s.k;
            const err = (key: string) => a.fieldErrors[`${i}.${key}`] ?? null;
            const available = products.filter((p) => !s.productSlugs.includes(p.slug));
            return (
              <li key={s.k} className="rounded-lg border border-outline-variant/60">
                <div className="flex items-center gap-2 px-3 py-1.5">
                  <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : s.k)} className="min-w-0 flex-1 rounded-md py-1 text-start">
                    <span className="block truncate text-body-sm font-bold text-on-surface">{s.title || "Nouvelle section"}</span>
                    <span className="block text-body-sm text-on-surface-variant">
                      {s.productSlugs.length} {s.productSlugs.length > 1 ? tr("plats") : tr("plat")}, {s.active ? tr("affichée") : tr("masquée")}
                    </span>
                  </button>
                  {Object.keys(a.fieldErrors).some((key) => key.startsWith(`${i}.`)) && <Badge tone="danger" icon="error">{tr("À corriger")}</Badge>}
                  <IconBtn icon={s.active ? "visibility" : "visibility_off"} label={s.active ? tr("Masquer la section {v0}", { v0: i + 1 }) : tr("Afficher la section {v0}", { v0: i + 1 })} onClick={() => patch(s.k, { active: !s.active })} />
                  <IconBtn icon="arrow_upward" label={tr("Monter la section {v0}", { v0: i + 1 })} disabled={i === 0} onClick={() => move(i, -1)} />
                  <IconBtn icon="arrow_downward" label={tr("Descendre la section {v0}", { v0: i + 1 })} disabled={i === list.length - 1} onClick={() => move(i, 1)} />
                  <IconBtn icon={isOpen ? "expand_less" : "expand_more"} label={isOpen ? tr("Replier") : tr("Modifier")} onClick={() => setOpen(isOpen ? null : s.k)} />
                </div>
                {isOpen && (
                  <div className="grid grid-cols-1 gap-4 border-t border-outline-variant/50 p-4 md:grid-cols-2">
                    <InputField label={tr("Titre")} required value={s.title} maxLength={120} error={err("title")} onChange={(e) => patch(s.k, { title: e.target.value, ...(s.isNew ? { key: slugify(e.target.value) } : {}) })} containerClassName="md:col-span-2" />
                    <InputField label={tr("Titre en arabe")} dir="rtl" lang="ar" value={s.titleAr} maxLength={120} error={err("titleAr")} onChange={(e) => patch(s.k, { titleAr: e.target.value })} containerClassName="md:col-span-2" />
                    <InputField label={tr("Surtitre")} required value={s.kickerLabel} maxLength={50} error={err("kicker.label")} onChange={(e) => patch(s.k, { kickerLabel: e.target.value })} />
                    <InputField label={tr("Ancre de la section")} value={s.key} readOnly={!s.isNew} error={err("key")} hint={tr("Lien #ancre ; fixée à la création.")} onChange={(e) => patch(s.k, { key: slugify(e.target.value) })} />
                    <div className="md:col-span-2">
                      <TonePicker label={tr("Couleur du surtitre")} value={s.kickerTone} onChange={(t) => patch(s.k, { kickerTone: t })} />
                    </div>
                    <TextAreaField label={tr("Texte")} rows={2} value={s.text} maxLength={300} error={err("text")} onChange={(e) => patch(s.k, { text: e.target.value })} containerClassName="md:col-span-2" />
                    <InputField label={tr("Information (facultative)")} value={s.metaText} maxLength={60} error={err("meta.text")} onChange={(e) => patch(s.k, { metaText: e.target.value })} />
                    <div className="grid grid-cols-2 gap-3">
                      <InputField label={tr("Lien : texte")} value={s.asideText} maxLength={60} error={err("aside.text")} onChange={(e) => patch(s.k, { asideText: e.target.value })} />
                      <InputField label={tr("Lien : adresse")} value={s.asideHref} error={err("aside.href")} onChange={(e) => patch(s.k, { asideHref: e.target.value })} />
                    </div>

                    <div className="md:col-span-2">
                      <p className="mb-1.5 text-label-md font-bold text-on-surface">{tr("Plats de la section")}</p>
                      {s.productSlugs.length === 0 ? (
                        <p className="mb-2 text-body-sm text-on-surface-variant">{tr("Aucun plat choisi.")}</p>
                      ) : (
                        <ol className="mb-2 divide-y divide-outline-variant/40 rounded-lg border border-outline-variant/50">
                          {s.productSlugs.map((slug, j) => (
                            <li key={slug} className="flex items-center gap-1 px-3 py-0.5">
                              <span className="min-w-0 flex-1 truncate text-body-sm">{names.get(slug) ?? `${slug} (introuvable)`}</span>
                              <IconBtn icon="arrow_upward" label={tr("Monter {v0}", { v0: names.get(slug) ?? slug })} disabled={j === 0} onClick={() => { const n = [...s.productSlugs]; [n[j - 1], n[j]] = [n[j], n[j - 1]]; patch(s.k, { productSlugs: n }); }} />
                              <IconBtn icon="arrow_downward" label={tr("Descendre {v0}", { v0: names.get(slug) ?? slug })} disabled={j === s.productSlugs.length - 1} onClick={() => { const n = [...s.productSlugs]; [n[j + 1], n[j]] = [n[j], n[j + 1]]; patch(s.k, { productSlugs: n }); }} />
                              <IconBtn icon="close" variant="danger" label={tr("Retirer {v0}", { v0: names.get(slug) ?? slug })} onClick={() => patch(s.k, { productSlugs: s.productSlugs.filter((x) => x !== slug) })} />
                            </li>
                          ))}
                        </ol>
                      )}
                      {s.productSlugs.length < 12 && (
                        <SelectField
                          label={<span className="sr-only">{tr("Ajouter un plat à la section")}</span>}
                          value=""
                          placeholder={tr("Ajouter un plat…")}
                          onChange={(e) => e.target.value && patch(s.k, { productSlugs: [...s.productSlugs, e.target.value] })}
                          options={available.map((p) => ({ value: p.slug, label: p.name }))}
                          error={err("productSlugs")}
                          containerClassName="max-w-sm"
                        />
                      )}
                    </div>
                    <Switch className="md:col-span-2" checked={s.active} onChange={(v) => patch(s.k, { active: v })} label={tr("Afficher cette section")} />
                    <div className="md:col-span-2">
                      <Btn variant="danger" size="sm" icon="delete" onClick={() => { setList((l) => l.filter((x) => x.k !== s.k)); setOpen(null); }}>
                        {tr("Supprimer la section")}
                      </Btn>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
      <FormError message={null} />
      <SaveBar inPanel dirty={dirty} pending={a.pending} done={a.done} error={a.formError} onSave={save} onReset={() => setList(initial)} />
    </Panel>
  );
}
