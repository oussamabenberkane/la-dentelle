import type { LatLng } from "@/lib/tracking";

export interface MapPoint extends LatLng {
  label: string;
}

export interface TrackingMapProps {
  restaurant: MapPoint;
  destination: MapPoint;
  /** Latest courier position (account owner, `en_route`), else null. */
  courier: (LatLng & { label: string }) | null;
  className?: string;
}
