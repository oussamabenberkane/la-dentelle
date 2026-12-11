"use client";

import Image from "next/image";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { useT } from "@/lib/i18n/client";

export function NotFoundContent() {
  const t = useT();
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-20 text-center">
      <Image src="/images/logo.png" alt="La Dentelle" width={96} height={96} className="mb-6 size-24 rounded-full" />
      <h1 className="text-[24px] font-bold text-primary">{t("Page introuvable")}</h1>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href="/menu" className={buttonClasses({ size: "lg" })}>
          <Icon name="restaurant_menu" size={20} /> {t("Voir la carte")}
        </Link>
        <Link href="/" className={buttonClasses({ variant: "secondary", size: "lg" })}>
          {t("Accueil")}
        </Link>
      </div>
    </div>
  );
}
