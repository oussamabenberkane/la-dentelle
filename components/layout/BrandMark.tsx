"use client";

import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/cn";

export function BrandMark({ size = 44, withName = true, className }: { size?: number; withName?: boolean; className?: string }) {
  return (
    <Link href="/" className={cn("flex shrink-0 items-center gap-2.5", className)}>
      <Image src="/images/logo.png" alt={withName ? "" : "La Dentelle"} width={size} height={size} loading="eager" className="rounded-full" style={{ width: size, height: size }} />
      {withName && (
        <span className="whitespace-nowrap text-[17px] font-bold tracking-tight text-primary" dir="ltr">
          La Dentelle
        </span>
      )}
    </Link>
  );
}
