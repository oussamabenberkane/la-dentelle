import { Suspense } from "react";
import { GroupTransition } from "@/components/layout/PageTransition";
import { SessionData } from "@/components/providers/SessionData";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense fallback={null}>
        <SessionData />
      </Suspense>
      <GroupTransition>
        <main id="contenu" className="flex w-full flex-1 flex-col bg-surface">
          {children}
        </main>
      </GroupTransition>
    </>
  );
}
