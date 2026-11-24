import { z } from "zod";
import type { OrderStatus } from "./enums";

export const DASHBOARD_RANGES = ["today", "7d", "30d"] as const;
export type DashboardRange = (typeof DASHBOARD_RANGES)[number];
export const DashboardRangeSchema = z.enum(DASHBOARD_RANGES);

export const DASHBOARD_RANGE_LABEL: Record<DashboardRange, string> = {
  today: "Aujourd'hui",
  "7d": "7 jours",
  "30d": "30 jours",
};

/** `orders.csv` and `customers.csv` (`GET /api/admin/exports/[kind]`). */
export const EXPORT_KINDS = ["orders", "customers"] as const;
export type ExportKind = (typeof EXPORT_KINDS)[number];

export const ExportQuerySchema = z.object({
  kind: z.enum(EXPORT_KINDS),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

// ------------------------------------------------------------------ DTO

export interface DashboardKpisDTO {
  range: DashboardRange;
  /** Algiers dates `YYYY-MM-DD` bounding the range (inclusive). */
  from: string;
  to: string;
  /** Delivered orders only. DA. */
  revenue: number;
  deliveredCount: number;
  /** Orders placed in the range, any status. */
  orderCount: number;
  refusedCount: number;
  cancelledCount: number;
  /** revenue / deliveredCount, 0 when none. */
  averageBasket: number;
  newCustomers: number;
  /** Average minutes from placement to delivery, null when no delivered order. */
  averageDeliveryMinutes: number | null;
  byStatus: Record<OrderStatus, number>;
  /** One point per Algiers day in the range. */
  series: { date: string; orders: number; revenue: number }[];
  topProducts: { slug: string; name: string; units: number; revenue: number }[];
  byZone: { zoneId: string; zoneName: string; orders: number; revenue: number }[];
}
