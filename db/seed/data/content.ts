/**
 * Home content, copied from `components/home/HeroCarousel.tsx` (SLIDES) and
 * `app/(shop)/page.tsx` (SECTIONS). Badge/kicker `tone` replaces the mock's Tailwind classes:
 * secondary-container → secondary · primary-fixed → tint · primary-container → primary.
 */

export const HERO_SLIDES = [
  {
    image: "/images/products/matlouh-agneau-2.jpg",
    alt: "Sandwich matlouh à l'agneau confit 7h",
    badgeIcon: "local_fire_department",
    badgeLabel: "Nouveau à la carte",
    badgeTone: "secondary",
    title: "Les Nouveaux Sandwiches Gastronomiques & Matlouh Artisanal",
    text: "Le pain matlouh moelleux cuit sur pierre, farci d'agneau confit 7h, de sauces chermoula parfumées ou de poulet fermier braisé au hmiss grillé.",
    ctaLabel: "Commander un Sandwich",
    ctaHref: "/#sandwiches",
    secondaryCtaLabel: "Explorer Tout le Menu",
    secondaryCtaHref: "/menu",
  },
  {
    image: "/images/products/grand-plateau-1.jpg",
    alt: "Plateau de makrout el louz et pâtisseries algéroises",
    badgeIcon: "diamond",
    badgeLabel: "Terroir d'Alger & Casbah",
    badgeTone: "tint",
    title: "Haute Pâtisserie & Douceurs Algéroises",
    text: "Coffrets dégustation Makrout El Louz velouté au citron, Dziriettes dentelées, Cornes de Gazelle et Samsa croustillante au miel d'oranger.",
    ctaLabel: "Découvrir les Douceurs",
    ctaHref: "/#douceurs",
    noteIcon: "card_giftcard",
    noteLabel: "Emballages cadeaux précieux",
  },
  {
    image: "/images/products/rechta-1.jpg",
    alt: "Rechta algéroise impériale",
    badgeIcon: "electric_moped",
    badgeLabel: "35 min chrono",
    badgeTone: "primary",
    title: "Livraison Express Chaude & Isotherme sur Tout Alger",
    text: "Vos plats emblématiques (Rechta impériale, Couscous Constantinois, Tajines) scellés sous cloche thermique à 65°C pour une dégustation restaurant à domicile.",
    ctaLabel: "Voir les Plats Signatures",
    ctaHref: "/#plats-signatures",
  },
] as const;

export const HOME_SECTIONS = [
  {
    key: "sandwiches",
    kicker: "Street Food Haute Couture",
    kickerTone: "secondary",
    metaIcon: "timer",
    metaText: "Prêt en 12–15 min",
    title: "Sandwiches Gastronomiques & Pain Matlouh Artisanal",
    text: "Pains traditionnels pétris chaque matin et garnis de viandes tendres effilochées, marinades aux épices nobles et sauces signature.",
    asideText: "4 créations du chef",
    slugs: ["matlouh-agneau-confit", "matlouh-poulet-hmiss", "merguez-oran-frites", "brioche-kebda-mchermla"],
  },
  {
    key: "douceurs",
    kicker: "Atelier Sucre & Miel Pur",
    kickerTone: "tint",
    metaIcon: "eco",
    metaText: "Amandes de Blida",
    title: "Pâtisseries & Douceurs de la Casbah",
    text: "Les joyaux sucrés du patrimoine algérois façonnés à la main, nappés de miel sauvage et parfumés à la fleur d'oranger distillée.",
    asideText: "Voir tous les coffrets cadeaux",
    asideHref: "/menu?categorie=douceurs",
    slugs: ["makrout-el-louz-dziriettes", "tcharek-samsa-miel", "mhalbi-fleur-oranger", "brioche-mona"],
  },
  {
    key: "plats-signatures",
    kicker: "Haute Cuisine d'Apparat",
    kickerTone: "primary",
    metaText: "Emballage isotherme scellé 65°C",
    title: "Grands Plats de Terroir & Spécialités d'Honneur",
    text: "Les grands classiques séculaires de notre gastronomie mijotés par nos maîtres-queux, prêts à servir sur vos tables.",
    asideText: "Portions copieuses 1 à 2 pers.",
    slugs: ["rechta-imperiale", "couscous-royal-constantinois", "tajine-lham-lahlou", "chorba-frik-boureks"],
  },
] as const;
