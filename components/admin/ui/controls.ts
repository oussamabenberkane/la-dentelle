/** Shared class strings for admin form controls (density from `app/(admin)/admin.css`). */
export const adminControl =
  "w-full min-h-(--adm-ctl-h) rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-body-sm text-on-surface " +
  "placeholder:text-outline transition-[border-color,box-shadow] outline-none " +
  "hover:border-(--adm-line-strong) focus:border-primary-container focus:ring-2 focus:ring-(--adm-lime) " +
  "aria-[invalid=true]:border-error aria-[invalid=true]:ring-1 aria-[invalid=true]:ring-error/40 " +
  "disabled:bg-surface-container-low disabled:text-on-surface-variant disabled:cursor-not-allowed read-only:bg-surface-container-low";

export const adminTextarea = `${adminControl} py-2 leading-5 resize-y`;
