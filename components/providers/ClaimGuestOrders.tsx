"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { claimGuestOrder } from "@/app/actions/orders";
import { forgetGuestOrder, getGuestOrders } from "@/lib/store/guest-orders";
import { useSession } from "@/lib/store/session";
import { toast } from "@/components/ui/Toast";

let running = false;

/** Once signed in, attaches the orders placed as a guest from this browser to the account. Renders nothing. */
export function ClaimGuestOrders() {
  const router = useRouter();
  const userId = useSession().viewer?.userId;

  useEffect(() => {
    if (!userId || running) return;
    const pending = getGuestOrders();
    if (!pending.length) return;
    running = true;
    void (async () => {
      let attached = 0;
      try {
        // One at a time: Server Actions are dispatched sequentially anyway.
        for (const order of pending) {
          const res = await claimGuestOrder(order);
          if (res.ok) attached += 1;
          // NOT_FOUND / VALIDATION are final (already claimed or expired); anything else is retried next visit.
          if (res.ok || res.code === "NOT_FOUND" || res.code === "VALIDATION") forgetGuestOrder(order.orderId);
        }
      } catch {
        /* offline: retried next visit */
      } finally {
        running = false;
      }
      if (attached) {
        toast({
          title: attached > 1 ? "Commandes rattachées à votre compte" : "Commande rattachée à votre compte",
          description: "Retrouvez-la dans « Mes commandes ».",
          icon: "receipt_long",
        });
        router.refresh();
      }
    })();
  }, [userId, router]);

  return null;
}
