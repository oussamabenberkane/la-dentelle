"use client";

/**
 * Guest orders placed from this browser (id + tracking token), kept so they can be attached to the
 * account the visitor creates or signs into afterwards, whichever way they get there. Only the server
 * decides whether a claim is valid.
 */
export interface GuestOrderRef {
  orderId: string;
  token: string;
}

const KEY = "ladentelle:guest-orders";
const MAX = 10;

export function getGuestOrders(): GuestOrderRef[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((o): o is GuestOrderRef => typeof o?.orderId === "string" && typeof o?.token === "string");
  } catch {
    return [];
  }
}

function save(list: GuestOrderRef[]) {
  try {
    if (list.length) window.localStorage.setItem(KEY, JSON.stringify(list));
    else window.localStorage.removeItem(KEY);
  } catch {
    /* storage full or disabled: the tracking link still claims the order */
  }
}

export function rememberGuestOrder(ref: GuestOrderRef) {
  save([...getGuestOrders().filter((o) => o.orderId !== ref.orderId), ref].slice(-MAX));
}

export function forgetGuestOrder(orderId: string) {
  save(getGuestOrders().filter((o) => o.orderId !== orderId));
}
