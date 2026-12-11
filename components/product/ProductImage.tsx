import Image from "next/image";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/Icon";

interface Props {
  product: { name: string; images: string[]; icon?: string };
  index?: number;
  sizes: string;
  className?: string;
  imgClassName?: string;
  priority?: boolean;
}

/** Product photo, or a quiet icon tile for dishes without one yet. Fills its positioned parent. */
export function ProductImage({ product, index = 0, sizes, className, imgClassName, priority }: Props) {
  const src = product.images[index];
  return (
    <div className={cn("absolute inset-0 overflow-hidden bg-surface-container", className)}>
      {src ? (
        <Image src={src} alt={product.name} fill sizes={sizes} loading={priority ? "eager" : "lazy"} className={cn("object-cover", imgClassName)} />
      ) : (
        <div role="img" aria-label={product.name} className="absolute inset-0 grid place-items-center bg-surface-container text-primary-container">
          <Icon name={product.icon ?? "restaurant"} size={32} />
        </div>
      )}
    </div>
  );
}
