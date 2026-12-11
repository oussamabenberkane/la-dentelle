"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState, useTransition } from "react";
import { toast } from "@/components/ui/Toast";
import type { ActionResult } from "@/lib/contracts/result";

export interface RunOptions<T> {
  /** Past-tense verb of the button ("Enregistré" for "Enregistrer"): shown in a toast and by `done`. */
  done?: string;
  /** Called with the action's data after a successful result. */
  onSuccess?: (data: T) => void;
  /** Refresh the server-rendered page afterwards (default true). */
  refresh?: boolean;
  /** Do not toast on success (for quick toggles that confirm themselves). */
  quiet?: boolean;
}

/**
 * Runs a Server Action from an admin form: pending state, `fieldErrors` keyed by path, a form-level
 * error message and a success confirmation that reuses the button's verb ("Enregistrer" → "Enregistré").
 *
 *   const a = useAdminAction();
 *   <Btn loading={a.pending} onClick={() => a.run(() => saveCategory(input), { done: "Enregistré" })}>Enregistrer</Btn>
 *   <TextField error={a.fieldErrors["fee"]} … />   {a.formError && <FormError message={a.formError} />}
 */
export function useAdminAction() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const clear = useCallback(() => {
    setFieldErrors({});
    setFormError(null);
    setDone(null);
  }, []);

  const run = useCallback(
    <T,>(action: () => Promise<ActionResult<T>>, options: RunOptions<T> = {}): Promise<ActionResult<T>> => {
      setFieldErrors({});
      setFormError(null);
      setDone(null);
      return new Promise((resolve) => {
        startTransition(async () => {
          let result: ActionResult<T>;
          try {
            result = await action();
          } catch {
            result = { ok: false, code: "INTERNAL", message: "Connexion impossible. Vérifiez votre réseau et réessayez." };
          }
          if (result.ok) {
            if (options.done) {
              setDone(options.done);
              if (!options.quiet) toast({ title: options.done });
            }
            options.onSuccess?.(result.data);
            if (options.refresh !== false) router.refresh();
          } else {
            setFieldErrors(result.fieldErrors ?? {});
            setFormError(result.message);
            if (result.code === "UNAUTHENTICATED") router.push("/admin/connexion");
          }
          resolve(result);
        });
      });
    },
    [router],
  );

  return { pending, fieldErrors, formError, done, run, clear };
}
