import type { LngLat } from "@/lib/contracts/orders";
import type { LatLng } from "@/lib/tracking";

export interface MapPoint extends LatLng {
  label: string;
}

export interface TrackingMapProps {
  restaurant: MapPoint;
  destination: MapPoint;
  /** Latest courier position (account owner, `en_route`), else null. */
  courier: (LatLng & { label: string }) | null;
  /** Road route restaurant → destination, drawn by the live map; null = straight dashed line. */
  route?: LngLat[] | null;
  className?: string;
}
