# Admin: Clients and Équipe

Both screens are people lists that staff act on (call, message, change access), so they share one structure. Tool surface, French only, tokens only.

## Layout (both screens)

1. A hairline-divided strip of five figures (same device as the dashboard).
2. Something to act on: "Meilleurs clients" on Clients, a "À vérifier" list on Équipe.
3. Search, sort or role filter.
4. From 80 rem (`xl`): table on the left, a sticky 24 rem side panel on the right (same pattern as the order board). Below: full-width cards. On Clients the cards open the detail page; on Équipe they open a bottom sheet.

Why `xl` and not `lg`: with the 15 rem sidebar, a table plus a panel needs about 1280 px.

The one memorable element is the **avatar with a dotted ring** (`components/admin/ui/Avatar.tsx`), the brand's circular dentelle device. The ring marks people the screen singles out (best clients, the open record). Tint is a hash of the id, so a person keeps their colour everywhere.

## Clients

- **Segments are derived, never stored** (`lib/contracts/customers.ts`). Precedence: Jamais commandé, À relancer (no order for 45 days), Fidèle (3 or more orders), Nouveau (signed up under 30 days ago), Actif. A lapsed regular shows as À relancer because that is the actionable state. Thresholds are the constants `LAPSED_DAYS`, `LOYAL_ORDERS`, `NEW_DAYS`.
- **Recommended action** per segment sits in the panel, with call, WhatsApp (pre-filled neutral draft) and email buttons. Nothing is shown for a plain active customer.
- **Sort** (`?sort=`): dernière commande (default), montant livré, commandes, inscription. **Filter** `?segment=lapsed`, toggled from the "À relancer" figure. The selected client is `?id=`.
- Sorting and filtering happen in SQL (a grouped subquery joined to `user`), so pagination stays correct.
- **Private note** per customer: table `customer_notes` (migration 0013), permission `customers:write` (admin only), action `saveCustomerNote`. An empty note deletes the row. The audit entry stores the note length, never its text.
- Detail page `/admin/clients/[id]` reuses the panel parts and adds the full order history.

## Équipe

- Figures: active members, administrators, couriers, couriers on a delivery now, never signed in.
- **À vérifier** only appears when something is wrong: no active courier, a single active admin, invitations never used. Each has a button where one makes sense.
- Role and access moved out of the table into the panel, so a stray click on a row cannot change someone's rights. Role and access rules are unchanged (last admin and owner protections live in `app/actions/admin/staff.ts`).
- New action `updateStaffProfile` (name, phone, vehicle). The audit entry lists the fields changed, not their values.
- Courier workload (`activeOrders`, `delivered30d`, `lastDeliveredAt`) is computed in `listStaff` with the same "active" statuses as the courier assignment list.
- Staff phones are free-form, so they are normalised only when building `tel:` and WhatsApp links.

## Known

- In `next dev`, pages that call `pageGate` first can log "unexpected `new Date()` while prerendering" from the session read. The unmodified Réglages page does the same; it is a dev-time check and does not affect `next build`.
