# La Dentelle: information from Instagram, and what it affects in the app

Source: [@la_dentelle_restaurant](https://www.instagram.com/la_dentelle_restaurant/), logged-out view, read on 2026-12-11.

Not yet confirmed by the restaurant. Check these facts with them before changing the app.

## 1. Business information

| Field | Value on Instagram |
|---|---|
| Name | "La dentelle restaurant" (account display name: `La_dentelle_06`) |
| City | Béjaïa |
| Address | Edimco, en face BNP Paribas (posts are tagged "Cité Edimco") |
| Phone | 0784175486 (`+213 784 17 54 86`) |
| Hours | "Sam-jeudi: 10h-00h00" (Friday is not listed, so probably closed) |
| Delivery | "Livraison disponible" |
| Map | https://maps.app.goo.gl/76CscS75BH9U84pRA (coordinates not read) |
| Followers / following | 9,071 / 3 |
| Story highlights | Cocktails, Menu, Anniversaire (contents not readable) |

## 2. Posts

Captions are summarized; quoted text is a verbatim excerpt.

| Date (2026) | Content | Likes | Comments | Link |
|---|---|---|---|---|
| Nov 14 | Reel, caption not readable. Auto description mentions chocolate cake and mousse | not read | not read | [reel](https://www.instagram.com/reel/DfU6B-WPHwq/) |
| Oct 12 | Friendly, family setting with a family room. "Envie d’un bon repas dans une ambiance conviviale et familiale ?" Auto description: pasta | 87 | 0 | [post](https://www.instagram.com/p/DeZPVe3jJyX/) |
| Oct 12 | Meal boxes delivered to businesses, banks, schools and work teams, for breaks, meetings and events. "LA DENTELLE S’OCCUPE DE VOS REPAS !" | 49 | 0 | [reel](https://www.instagram.com/reel/DeZ724GPC0n/) |
| Sep 16 | Strawberry mojito. "Notre Mojito Fraise🍓 est là pour rafraîchir vos envies 💚" | 51 | 2 | [post](https://www.instagram.com/p/DdWkPLLDJQo/) |
| Sep 6 | Poutine (fries, sauce, melted cheese). "Disponible dès aujourd’hui sur place et à emporter." | 123 | 3 | [post](https://www.instagram.com/p/Dc8xT8qDAQ_/) |
| Sep 1 | Teaser for a new identity, atmosphere and experience. "Quelque chose de nouveau se prépare chez La Dentelle…" | 70 | 1 | [post](https://www.instagram.com/p/Dcvs07HMUPF/) |
| Apr 9 | Bookings open for birthdays and other events. "Les réservations sont ouvertes pour tous vos événements 🎂✨" | 372 | 5 | [reel](https://www.instagram.com/reel/DW7BNBhjHe2/) |

Hashtags seen: `#LaDentelle` `#CuisineGourmande` `#SalleFamiliale` `#BoxRepas` `#Livraison` `#MojitoFraise` `#Cocktail` `#poutine` `#bejaia` `#foodbejaia` `#fastfoodbejaia` `#ComingSoon` `#NouveauConcept` `#fastfood` `#anniversary`

## 3. What this says about the restaurant

- Casual and family-oriented, with a fast-food side (poutine, pasta, cocktails, desserts).
- Services: dine-in, takeaway, delivery, event bookings, meal boxes for organisations.
- The app presents it as Algerian fine dining in Hydra, Algiers. That positioning does not match anything seen on Instagram.

Menu items actually seen: poutine, mojito fraise. Pasta and chocolate desserts appear only in Instagram's automatic image descriptions. **No prices were found.**

## 4. What to change in the app

Line numbers and values are as of commit `bed5663` (2026-12-11), which replaced delivery zones with a map pin, a flat delivery fee and a delivery window set in the settings.

### Settings and data

| Item | Current value | New value | Where |
|---|---|---|---|
| Address | 14, Chemin Abdelkader Gadouche, Hydra, Alger | Cité Edimco, en face BNP Paribas, Béjaïa | `db/seed/data/settings.ts:9` |
| Phone | +213 (0) 23 54 88 90 | +213 (0) 784 17 54 86 | `db/seed/data/settings.ts:6` |
| Concierge phone | +213 (0) 21 48 49 50 | none found | `db/seed/data/settings.ts:7` |
| WhatsApp | +213 (0) 550 12 34 56 | none found | `db/seed/data/settings.ts:8` |
| Hours | Sun–Thu 11:30–23:00, Fri 14:00–23:30, Sat 11:30–23:30 | Sat–Thu 10:00–00:00, Friday to confirm | `db/seed/data/settings.ts:21-23` |
| Restaurant coordinates | 36.731, 3.016 (Algiers) | from the Google Maps link | `db/seed/data/delivery.ts:14` |
| Delivery fee | 600 DA, free from 3 000 DA | to get from the restaurant | `db/seed/data/delivery.ts:11`, `db/seed/data/settings.ts:13` |
| Demo addresses | Hydra, El Biar, Alger Centre, Ben Aknoun | Béjaïa places | `db/seed/data/delivery.ts:2-7` |
| Menu | Algerian fine-dining catalogue with Algiers localities | real menu and prices | `db/seed/data/products.ts` |
| Banners and offer text | "Livraison Express sur Tout Alger", "Offre Alger" | Béjaïa wording | `db/seed/data/content.ts`, `db/seed/data/settings.ts:31-32` |

Seed files only fill a fresh database. On a live one, restaurant settings and hours are edited in `/admin`.

### Code that assumes Algiers (blocks a move to Béjaïa)

Béjaïa is around longitude 5, outside both bounding boxes below, so these must change **before** Béjaïa coordinates can be saved or tracked.

| File | What it does |
|---|---|
| `lib/server/settings/algiers-bounds.ts:4` | `ALGIERS_BOUNDS` rejects restaurant coordinates outside Algiers |
| `app/actions/admin/settings.ts:47-50` | Error messages naming Algiers and its latitude/longitude ranges |
| `app/api/courier/position/route.ts:19,45` | Rejects courier GPS positions outside Algiers |
| `components/admin/ops/use-position-sharing.ts:107` | Courier error message "hors d'Alger" |
| `components/map/geocoding.ts:15,52` | `ALGIERS_CENTER` centres the address-picker map and biases address search |
| `lib/tracking.ts:11` | `MAP_BOUNDS` of the static tracking map |
| `components/tracking/TrackingMap.tsx:62`, `TrackingView.tsx:227` | Static map image `/images/map-alger.png` |

The time zone is unaffected (Béjaïa is also UTC+1).

### Hardcoded text mentioning Algiers or Hydra

Search again for `Alger`, `Hydra` and `Casbah` when editing.

- `app/layout.tsx:27,30` (site title and description)
- `app/(shop)/menu/page.tsx:10,27,37`
- `app/(shop)/confidentialite/page.tsx:120`
- `app/(auth)/connexion/page.tsx:10`
- `components/layout/SiteFooter.tsx:24,52`, `DesktopHeader.tsx:105`
- `components/home/HeroCarousel.tsx:13`, `DeliveryBanner.tsx:21`
- `components/auth/AuthScreen.tsx:131,146,163,274`
- `components/account/AccountView.tsx:52,242,290`
- `components/cart/CartView.tsx:31`
- `components/checkout/CheckoutView.tsx:382,465`
- `components/tracking/TrackingView.tsx:28,358`
- `components/orders/OrderParts.tsx:108`
- `components/admin/ops/TicketView.tsx:20` (printed ticket)
- `components/admin/views/ContentView.tsx:49` (placeholder)
- `CLAUDE.md` project snapshot

"Heure d'Alger" in the admin refers to the time zone and can stay.

### Possible additions

- Link to the Instagram account.
- Event and birthday booking (a contact block would be enough to start).
- Meal boxes for businesses and schools.

## 5. Still needed from the restaurant

1. Confirmation that this account is theirs and that Béjaïa is the right location.
2. Full menu with prices (screenshots of the "Menu" and "Cocktails" highlights).
3. Delivery areas, fees and minimum order.
4. Whether they are closed on Friday.
5. Exact map location.
6. Logo and photos they allow the site to use.
7. What the "new concept" teased in September is, since it may change the branding.
