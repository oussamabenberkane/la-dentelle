"use client";

import { useT } from "@/lib/i18n/client";
import { upload } from "@vercel/blob/client";
import Image from "next/image";
import { useId, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { Btn, IconBtn } from "./Btn";
import { InputField } from "./Fields";

export const MAX_UPLOAD_MB = 6;
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];
const EXTENSION: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif" };

export type UploadFolder = "products" | "hero";

function safeName(file: File): string {
  const base = file.name
    .replace(/\.[^.]+$/, "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${base || "photo"}.${EXTENSION[file.type] ?? "jpg"}`;
}

/** Uploads one image straight to Vercel Blob (token from `/api/admin/uploads`). Returns the public URL. */
async function uploadImage(file: File, folder: UploadFolder, onProgress: (percent: number) => void): Promise<string> {
  const blob = await upload(`${folder}/${safeName(file)}`, file, {
    access: "public",
    handleUploadUrl: "/api/admin/uploads",
    onUploadProgress: ({ percentage }) => onProgress(Math.round(percentage)),
  });
  return blob.url;
}

function checkFile(file: File): string | null {
  if (!TYPES.includes(file.type)) return "Format non pris en charge. Utilisez une image jpg, png, webp ou avif.";
  if (file.size > MAX_UPLOAD_MB * 1024 * 1024) return `Photo trop lourde (${MAX_UPLOAD_MB} Mo maximum). Réduisez-la puis réessayez.`;
  return null;
}

const UPLOAD_FAILED = "Le téléversement a échoué. Vérifiez votre connexion et le format de la photo, puis réessayez.";

/** Upload state shared by the single and list uploaders. */
function useUpload(folder: UploadFolder) {
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const start = async (file: File): Promise<string | null> => {
    const problem = checkFile(file);
    if (problem) {
      setError(problem);
      return null;
    }
    setError(null);
    setProgress(0);
    try {
      return await uploadImage(file, folder, setProgress);
    } catch {
      setError(UPLOAD_FAILED);
      return null;
    } finally {
      setProgress(null);
    }
  };
  return { progress, error, start, clearError: () => setError(null) };
}

function Progress({ percent }: { percent: number }) {
  const tr = useT();
  return (
    <div className="absolute inset-0 grid place-items-center bg-surface-container-lowest/85">
      <div className="w-3/4 max-w-48">
        <div role="progressbar" aria-label={tr("Téléversement de la photo")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="h-1.5 overflow-hidden rounded-full bg-surface-container-high">
          <div className="h-full origin-left rounded-full bg-primary-container transition-transform" style={{ transform: `scaleX(${percent / 100})` }} />
        </div>
        <p className="tabular mt-1 text-center text-body-sm text-on-surface-variant">{percent} %</p>
      </div>
    </div>
  );
}

/**
 * One photo: drop/choose, progress bar, replace, remove. When `onAltChange` is given, the alternative text is
 * required (a field with an error until it is filled) — used for hero slides.
 */
export function ImageUploader({
  label,
  folder,
  value,
  onChange,
  alt,
  onAltChange,
  altError,
  error,
  aspect = "aspect-[4/3]",
  sizes = "320px",
  optional,
}: {
  label: string;
  folder: UploadFolder;
  value: string | null;
  onChange: (url: string | null) => void;
  alt?: string;
  onAltChange?: (alt: string) => void;
  altError?: string | null;
  error?: string | null;
  /** Tailwind aspect class of the preview box. */
  aspect?: string;
  sizes?: string;
  /** The photo may be removed (otherwise only replaced). */
  optional?: boolean;
}) {
  const tr = useT();
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const up = useUpload(folder);
  const shownError = up.error ?? error;

  const pick = async (file: File | undefined) => {
    if (!file) return;
    const url = await up.start(file);
    if (url) onChange(url);
    if (input.current) input.current.value = "";
  };

  return (
    <div>
      <p id={`${id}-l`} className="mb-1.5 text-label-md font-bold text-on-surface">
        {label}
      </p>
      <div
        className={cn("relative w-full overflow-hidden rounded-lg border bg-surface-container-low", aspect, shownError ? "border-error" : "border-outline-variant")}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void pick(e.dataTransfer.files[0]);
        }}
      >
        {value ? (
          <Image src={value} alt={alt || label} fill sizes={sizes} className="object-cover" />
        ) : (
          <button type="button" onClick={() => input.current?.click()} aria-labelledby={`${id}-l`} className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-on-surface-variant hover:bg-surface-container">
            <Icon name="add_photo_alternate" size={28} />
            <span className="text-body-sm font-bold">{tr("Ajouter une photo")}</span>
            <span className="text-body-sm">{tr("jpg, png, webp ou avif ·")}{" "}{MAX_UPLOAD_MB}{" "}{tr("Mo max")}</span>
          </button>
        )}
        {up.progress !== null && <Progress percent={up.progress} />}
      </div>
      <input ref={input} type="file" accept={TYPES.join(",")} className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void pick(e.target.files?.[0])} />
      {shownError && (
        <p role="alert" className="mt-1.5 flex items-start gap-1 text-body-sm text-error">
          <Icon name="error" size={16} className="mt-0.5" />
          {shownError}
        </p>
      )}
      {value && (
        <div className="mt-2 flex flex-wrap gap-2">
          <Btn size="sm" icon="upload" onClick={() => input.current?.click()} disabled={up.progress !== null}>
            {tr("Remplacer")}
          </Btn>
          {optional && (
            <Btn size="sm" variant="danger" icon="delete" onClick={() => onChange(null)} disabled={up.progress !== null}>
              {tr("Retirer la photo")}
            </Btn>
          )}
        </div>
      )}
      {onAltChange && (
        <InputField
          containerClassName="mt-3"
          label={tr("Texte alternatif")}
          required
          value={alt ?? ""}
          onChange={(e) => onAltChange(e.target.value)}
          error={altError ?? (value && !alt?.trim() ? "Décrivez la photo pour les personnes qui ne la voient pas." : null)}
          hint={tr("Décrit la photo pour les lecteurs d'écran, par exemple « Poutine au poulet et fromage fondant ».")}
          maxLength={160}
        />
      )}
    </div>
  );
}

/** Ordered list of photos (products): add, move earlier/later, remove. The first photo is the cover. */
export function ImageListUploader({
  label,
  folder,
  values,
  onChange,
  max = 8,
  error,
}: {
  label: string;
  folder: UploadFolder;
  values: string[];
  onChange: (urls: string[]) => void;
  max?: number;
  error?: string | null;
}) {
  const tr = useT();
  const input = useRef<HTMLInputElement>(null);
  const up = useUpload(folder);
  const shownError = up.error ?? error;

  const addFiles = async (files: FileList | null) => {
    if (!files) return;
    let next = values;
    for (const file of Array.from(files).slice(0, max - values.length)) {
      const url = await up.start(file);
      if (url) {
        next = [...next, url];
        onChange(next);
      }
    }
    if (input.current) input.current.value = "";
  };
  const move = (from: number, to: number) => {
    if (to < 0 || to >= values.length) return;
    const next = [...values];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
  };

  return (
    <div>
      <p className="mb-1.5 text-label-md font-bold text-on-surface">{label}</p>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
        {values.map((src, i) => (
          <li key={src} className="overflow-hidden rounded-lg border border-outline-variant bg-surface-container-low">
            <div className="relative aspect-[4/3]">
              <Image src={src} alt={tr("Photo {v0}", { v0: i + 1 })} fill sizes="200px" className="object-cover" />
              {i === 0 && <span className="absolute start-1.5 top-1.5 rounded-full bg-primary px-2 text-label-md font-bold text-on-primary">{tr("Photo principale")}</span>}
            </div>
            <div className="flex items-center justify-between px-1 py-0.5">
              <div className="flex">
                <IconBtn icon="chevron_left" label={tr("Déplacer la photo {v0} avant", { v0: i + 1 })} disabled={i === 0} onClick={() => move(i, i - 1)} />
                <IconBtn icon="chevron_right" label={tr("Déplacer la photo {v0} après", { v0: i + 1 })} disabled={i === values.length - 1} onClick={() => move(i, i + 1)} />
              </div>
              <IconBtn icon="delete" variant="danger" label={tr("Retirer la photo {v0}", { v0: i + 1 })} onClick={() => onChange(values.filter((_, j) => j !== i))} />
            </div>
          </li>
        ))}
        {values.length < max && (
          <li>
            <button
              type="button"
              onClick={() => input.current?.click()}
              disabled={up.progress !== null}
              className="relative flex aspect-[4/3] w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-outline bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low disabled:opacity-60"
            >
              <Icon name="add_photo_alternate" size={26} />
              <span className="text-body-sm font-bold">{tr("Ajouter")}</span>
              {up.progress !== null && <Progress percent={up.progress} />}
            </button>
          </li>
        )}
      </ul>
      <input ref={input} type="file" multiple accept={TYPES.join(",")} className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void addFiles(e.target.files)} />
      <p className="mt-1.5 text-body-sm text-on-surface-variant">
        {values.length}{" "}{tr("sur")}{" "}{max}{" "}{tr("photos · jpg, png, webp ou avif,")}{" "}{MAX_UPLOAD_MB}{" "}{tr("Mo maximum.")}
      </p>
      {shownError && (
        <p role="alert" className="mt-1 flex items-start gap-1 text-body-sm text-error">
          <Icon name="error" size={16} className="mt-0.5" />
          {shownError}
        </p>
      )}
    </div>
  );
}
