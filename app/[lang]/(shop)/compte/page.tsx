import { getT } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountData } from "@/components/account/AccountData";
import { PageTransition } from "@/components/layout/PageTransition";
import { PageSkeleton } from "@/components/ui/States";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("Mon compte"), robots: { index: false } };
}

export default function AccountPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton />}>
        <AccountData />
      </Suspense>
    </PageTransition>
  );
}
