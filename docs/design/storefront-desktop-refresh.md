# Desktop storefront refresh (2026-12-02)

Owner-approved polish of the desktop storefront. Green stays the brand primary; the goal is a calmer, more modern page.

## Decisions
- **Surfaces:** the mint surface ladder is replaced by a warm neutral ladder (`--color-surface #fbfaf7` … `surface-container-highest #e3e0d9`), applied globally (mobile included). Shadows are neutral, not green-tinted; the header uses a hairline instead of a shadow.
- **Green:** used for actions (add buttons, cart button, links) and three solid surfaces only: the hero panel, the full-width delivery band (`DeliveryEstimator`) and the footer (`--color-primary-deep #002b26`, deeper so it reads apart from the band above it). Headings and prices are ink (`on-surface`), not green.
- **Ochre:** small highlights only: the single card badge, the ribbon tag, promo codes, the cart count. No ochre buttons.
- **Type:** Plus Jakarta Sans only; bold/semibold instead of extrabold, tight tracking on headings.
- **Hero:** green panel with the copy + untouched photo beside it (no gradient wash). Labelled tabs with a filling progress bar replace dots and arrows; one white CTA, secondary CTA as an underlined link.
- **Cards (`FeatureCard`, `CatalogCard`):** one shared framed card: photo with at most one badge + favourite, name and price on one row, one-line description, full-width "Ajouter". Tags, pairing, origin, locality and prep time live on the product page.
- **Home sections:** no kicker pills; plain heading + description + quiet aside link over a hairline. Category bar is an underline tab bar.

## Content follow-up
Hero and section titles come from the back office and are written in Title Case ("Les Nouveaux Sandwiches Gastronomiques…"). Sentence case would suit the new look; that is a content edit, not code.
