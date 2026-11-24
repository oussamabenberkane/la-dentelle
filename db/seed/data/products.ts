/**
 * Product seed data, copied from the mock `lib/data/products.ts` (which STOREFRONT_UI deletes in
 * wave 4, so the seed must not import it). `rating` / `reviews` are dropped (hidden in v1) and
 * today's `popularity` becomes `popularityBaseline`. Order in this array = `sort`.
 */

export interface SeedProduct {
  slug: string;
  name: string;
  shortName: string;
  /** Category id (slug). */
  category: string;
  price: number;
  subtitle: string;
  description: string;
  story: string;
  badge?: string;
  origin: string;
  locality: string;
  pairing: string;
  unit?: string;
  /** Label ids, in display order. */
  labels: string[];
  tags: { icon?: string; label: string }[];
  prepMinutes: number;
  popularityBaseline: number;
  images: string[];
  icon?: string;
  ingredients: string[];
  allergens: string[];
  serves: string;
}

const img = (name: string) => `/images/products/${name}.jpg`;

export const PRODUCTS: SeedProduct[] = [
  // ---------------------------------------------------------------- Sandwiches
  {
    slug: "matlouh-agneau-confit",
    name: "Matlouh Épaule d'Agneau Confite 7h",
    shortName: "Matlouh Agneau",
    category: "sandwiches",
    price: 1100,
    subtitle: "Pain Matlouh au levain",
    description:
      "Effiloché d'agneau fondant cuit au feu doux, compotée d'oignons caramélisés et réduction de chermoula douce maison.",
    story:
      "Notre matlouh est pétri chaque matin et cuit sur pierre. L'épaule d'agneau des Hauts Plateaux confit sept heures à basse température avant d'être effilochée à la main, puis relevée d'une chermoula douce et d'une compotée d'oignons caramélisés au miel.",
    badge: "Signature",
    origin: "Street Food Haute Couture",
    locality: "Hydra",
    pairing: "Chermoula douce maison",
    labels: ["terroir", "halal", "signature"],
    tags: [
      { icon: "spa", label: "Terroir Algérien" },
      { icon: "verified", label: "Halal Certifié" },
    ],
    prepMinutes: 15,
    popularityBaseline: 10,
    images: [img("matlouh-agneau-1"), img("matlouh-agneau-2")],
    ingredients: ["Pain matlouh au levain", "Épaule d'agneau confite 7h", "Oignons caramélisés", "Chermoula douce", "Menthe fraîche"],
    allergens: ["Gluten"],
    serves: "1 personne",
  },
  {
    slug: "matlouh-poulet-hmiss",
    name: "Matlouh Suprême Poulet & Hmiss",
    shortName: "Matlouh Poulet",
    category: "sandwiches",
    price: 850,
    subtitle: "Pain Matlouh moelleux",
    description:
      "Blancs de poulet mariné au safran, poivrons braisés grillés à l'huile d'olive de Kabylie, fromage fondant crémeux.",
    story:
      "Le suprême de poulet fermier est mariné une nuit entière au safran de Tizi Ouzou, saisi à la plancha puis glissé dans un matlouh tiède avec un hmiss de poivrons grillés au feu de bois et un filet d'huile d'olive de Kabylie.",
    badge: "Best-Seller",
    origin: "Street Food Haute Couture",
    locality: "Sidi Yahia",
    pairing: "Hmiss grillé au feu de bois",
    labels: ["halal", "epice-doux"],
    tags: [
      { icon: "verified", label: "Halal Certifié" },
      { icon: "local_fire_department", label: "Épicé Doux" },
    ],
    prepMinutes: 12,
    popularityBaseline: 9,
    images: [img("matlouh-poulet-1")],
    ingredients: ["Pain matlouh", "Suprême de poulet fermier", "Safran", "Hmiss de poivrons", "Fromage frais"],
    allergens: ["Gluten", "Lait"],
    serves: "1 personne",
  },
  {
    slug: "merguez-oran-frites",
    name: "Merguez d'Oran & Frites Maison",
    shortName: "Merguez d'Oran",
    category: "sandwiches",
    price: 750,
    subtitle: "Galette Kesra fine",
    description:
      "Véritables merguez de bœuf et agneau pilées au mortier, frites fraîches dorées et harissa douce à l'ail confit.",
    story:
      "Une recette oranaise transmise de génération en génération : merguez de bœuf et d'agneau pilées au mortier avec carvi et paprika doux, servies dans une kesra fine avec des frites fraîches coupées à la main.",
    badge: "Tradition Oran",
    origin: "Street Food Haute Couture",
    locality: "Oran",
    pairing: "Harissa douce à l'ail confit",
    labels: ["halal", "epice-doux"],
    tags: [
      { icon: "verified", label: "Halal Certifié" },
      { icon: "local_fire_department", label: "Épicé Doux" },
    ],
    prepMinutes: 10,
    popularityBaseline: 6,
    images: [img("merguez-oran-1")],
    ingredients: ["Kesra fine", "Merguez bœuf & agneau", "Frites maison", "Harissa douce", "Ail confit"],
    allergens: ["Gluten"],
    serves: "1 personne",
  },
  {
    slug: "brioche-kebda-mchermla",
    name: "Brioché Kebda Mchermla",
    shortName: "Kebda Mchermla",
    category: "sandwiches",
    price: 950,
    subtitle: "Pain brioché tiède",
    description:
      "Foie de veau saisi à la minute, sauce dersa algéroise au cumin et piment doux, persil plat et citron frais.",
    story:
      "Grand classique des gargotes de la Casbah revisité : foie de veau saisi à la minute, nappé d'une dersa algéroise au cumin et piment doux, servi dans un pain brioché tiède.",
    badge: "Spécialité Alger",
    origin: "Street Food Haute Couture",
    locality: "Casbah",
    pairing: "Dersa algéroise au cumin",
    labels: ["halal", "terroir", "epice-doux"],
    tags: [
      { icon: "spa", label: "Terroir Algérien" },
      { icon: "verified", label: "Halal Certifié" },
    ],
    prepMinutes: 15,
    popularityBaseline: 5,
    images: [img("brioche-kebda-1")],
    ingredients: ["Pain brioché", "Foie de veau", "Dersa (ail, cumin, piment doux)", "Persil plat", "Citron"],
    allergens: ["Gluten", "Œufs", "Lait"],
    serves: "1 personne",
  },
  // ---------------------------------------------------------------- Entrées
  {
    slug: "chorba-frik-boureks",
    name: "Chorba Frik & Boureks Dorés",
    shortName: "Chorba & Bourek",
    category: "entrees",
    price: 1400,
    subtitle: "Blé vert des Aurès",
    description:
      "Blé vert concassé grillé de Sétif, agneau braisé, coriandre fraîche et menthe sauvage, accompagné de 2 boureks croustillants.",
    story:
      "La chorba frik est l'âme des tables algériennes. Notre frik de Sétif est grillé puis mijoté avec de l'agneau braisé, des tomates de la Mitidja et un bouquet de coriandre et de menthe sauvage. Servie avec citron et deux boureks au bœuf et persil.",
    badge: "Duo Salons",
    origin: "Recette Ancestrale",
    locality: "Tradition",
    pairing: "Servi avec citron & menthe",
    labels: ["terroir", "halal", "epice-doux"],
    tags: [
      { icon: "local_fire_department", label: "Frik de Sétif" },
      { icon: "verified", label: "Halal Certifié" },
    ],
    prepMinutes: 20,
    popularityBaseline: 8,
    images: [img("chorba-frik-1"), img("chorba-frik-2"), img("chorba-frik-3")],
    ingredients: ["Frik de Sétif", "Agneau", "Tomates de la Mitidja", "Coriandre", "Menthe", "Feuilles de brick"],
    allergens: ["Gluten", "Céleri"],
    serves: "1 personne",
  },
  {
    slug: "trio-boureks",
    name: "Trio de Boureks Croustillants",
    shortName: "Trio Boureks",
    category: "entrees",
    price: 1800,
    subtitle: "Dyouls artisanaux",
    description:
      "Feuilles de brick maison : viande hachée épicée & œuf coulant, crevettes sauvages de la baie & persil, fromage frais d'El Tarf.",
    story:
      "Nos dyouls sont étirés à la main chaque matin. Trois boureks, trois terroirs : viande hachée épicée et œuf coulant, crevettes sauvages de la baie d'Alger au persil, et fromage frais d'El Tarf.",
    badge: "Incontournable",
    origin: "Dyouls Artisanaux",
    locality: "Hydra, Alger",
    pairing: "3 pièces signature",
    unit: "3 pièces",
    labels: ["halal", "signature"],
    tags: [
      { icon: "verified", label: "Halal Certifié" },
      { icon: "set_meal", label: "Fruits de Mer" },
    ],
    prepMinutes: 15,
    popularityBaseline: 7,
    images: [img("trio-boureks-1"), img("trio-boureks-2")],
    ingredients: ["Feuilles de dyoul", "Viande hachée", "Œuf", "Crevettes sauvages", "Fromage frais", "Persil"],
    allergens: ["Gluten", "Œufs", "Crustacés", "Lait"],
    serves: "1 à 2 personnes",
  },
  {
    slug: "kesra-khobz-dar",
    name: "Duo Kesra & Khobz Dar Artisanal",
    shortName: "Kesra & Khobz",
    category: "entrees",
    price: 850,
    subtitle: "Four traditionnel",
    description:
      "Kesra croustillante à la semoule d'or et huile vierge de Kabylie, et Khobz Dar brioché aux graines de nigelle.",
    story:
      "Deux pains, deux gestes : la kesra, galette de semoule d'or et d'huile vierge de Kabylie cuite au tajine, et le khobz dar, pain maison brioché parsemé de graines de nigelle (sanoudj).",
    origin: "Four Traditionnel",
    locality: "Kabylie",
    pairing: "4 portions généreuses",
    unit: "4 portions",
    labels: ["vegetarien", "terroir"],
    tags: [
      { icon: "eco", label: "Végétarien" },
      { label: "Pétri chaque matin" },
    ],
    prepMinutes: 10,
    popularityBaseline: 4,
    images: [img("kesra-khobz-1")],
    ingredients: ["Semoule d'or", "Huile d'olive de Kabylie", "Farine", "Œufs", "Graines de nigelle"],
    allergens: ["Gluten", "Œufs"],
    serves: "2 à 4 personnes",
  },
  // ---------------------------------------------------------------- Plats
  {
    slug: "rechta-imperiale",
    name: "Rechta Algéroise Impériale",
    shortName: "Rechta Impériale",
    category: "plats",
    price: 2600,
    subtitle: "Pâtes fraîches main",
    description:
      "Lanières de pâte fine artisanale étuvées au beurre de ferme, poulet fermier doré, navets blancs fondants et jus parfumé à la cannelle de Ceylan.",
    story:
      "Plat mythique des fêtes algéroises, notre rechta est filée à la main puis étuvée trois fois au beurre de ferme. Elle est servie avec un poulet fermier doré, des navets blancs fondants, des pois chiches et une sauce blanche parfumée à la cannelle de Ceylan.",
    badge: "Plat Mythique",
    origin: "Terroir Algérois",
    locality: "Casbah, Alger",
    pairing: "Navets doux & pois chiches",
    labels: ["terroir", "halal", "signature"],
    tags: [
      { icon: "spa", label: "Terroir Algérien" },
      { icon: "verified", label: "Halal Certifié" },
    ],
    prepMinutes: 30,
    popularityBaseline: 10,
    images: [img("rechta-1"), img("rechta-2"), img("rechta-3"), img("rechta-4")],
    ingredients: ["Rechta filée main", "Poulet fermier", "Navets blancs", "Pois chiches", "Cannelle de Ceylan", "Beurre de ferme"],
    allergens: ["Gluten", "Lait"],
    serves: "1 à 2 personnes",
  },
  {
    slug: "couscous-royal-constantinois",
    name: "Couscous Royal Constantinois",
    shortName: "Couscous Royal",
    category: "plats",
    price: 3400,
    subtitle: "Souris d'agneau & légumes",
    description:
      "Semoule extra-fine roulée à la main, souris d'agneau des Hauts Plateaux confite 7 heures, légumes de saison et bouillon safrané de Tizi Ouzou.",
    story:
      "Roulée à la main et parfumée au smen, notre semoule extra-fine accompagne une souris d'agneau des Hauts Plateaux confite sept heures, des légumes de saison et un bouillon doré au safran de Tizi Ouzou servi à part.",
    badge: "Incontournable",
    origin: "Constantinois",
    locality: "Constantine",
    pairing: "Agneau confit & légumes nobles",
    labels: ["terroir", "halal", "signature"],
    tags: [
      { icon: "spa", label: "Terroir Algérien" },
      { icon: "verified", label: "Halal Certifié" },
    ],
    prepMinutes: 45,
    popularityBaseline: 9,
    images: [img("couscous-1"), img("couscous-2"), img("couscous-3"), img("couscous-4")],
    ingredients: ["Semoule extra-fine", "Souris d'agneau", "Courgettes", "Carottes", "Navets", "Safran", "Smen"],
    allergens: ["Gluten", "Lait"],
    serves: "1 à 2 personnes",
  },
  {
    slug: "tajine-lham-lahlou",
    name: "Tajine Lham Lahlou aux Fruits Dorés",
    shortName: "Lham Lahlou",
    category: "plats",
    price: 2900,
    subtitle: "Sucré-salé noble",
    description:
      "Mijoté doux d'agneau tendre, pruneaux fondants, abricots secs, poires pochées à l'eau de fleur d'oranger de Blida et amandes grillées.",
    story:
      "Le plat des grandes fêtes et du Ramadan : agneau tendre mijoté avec pruneaux, abricots secs et poires pochées à l'eau de fleur d'oranger de Blida, relevé d'un sirop de cannelle et d'amandes effilées grillées.",
    badge: "Fête Algéroise",
    origin: "Mets Impérial",
    locality: "Tlemcen",
    pairing: "Douceur & épices douces",
    labels: ["terroir", "halal", "sans-gluten", "epice-doux"],
    tags: [
      { icon: "spa", label: "Fleur d'Oranger Blida" },
      { label: "Sans Gluten" },
    ],
    prepMinutes: 35,
    popularityBaseline: 7,
    images: [img("lham-lahlou-1"), img("lham-lahlou-2"), img("lham-lahlou-3")],
    ingredients: ["Agneau", "Pruneaux", "Abricots secs", "Poires", "Fleur d'oranger", "Amandes", "Cannelle"],
    allergens: ["Fruits à coque"],
    serves: "1 à 2 personnes",
  },
  {
    slug: "mechoui-hmiss",
    name: "Épaule de Mechoui Fumée & Hmiss",
    shortName: "Mechoui Fumé",
    category: "plats",
    price: 3900,
    subtitle: "Rôtisserie noble",
    description:
      "Agneau nourri au thym sauvage des steppes, rôti lentement au feu de bois d'olivier. Accompagné de hmiss grillé à l'huile de Kabylie.",
    story:
      "Épaule d'agneau des steppes rôtie lentement au feu de bois d'olivier, frottée au cumin, à l'ail et au thym sauvage. Servie avec un hmiss de poivrons grillés et un pain matlouh tiède.",
    badge: "Rôtisserie",
    origin: "Rôtisserie Noble",
    locality: "Djelfa",
    pairing: "Pour les amateurs de viande",
    labels: ["terroir", "halal", "sans-gluten", "signature"],
    tags: [
      { icon: "local_fire_department", label: "Braisé au Bois d'Olivier" },
      { label: "Sans Gluten" },
    ],
    prepMinutes: 40,
    popularityBaseline: 6,
    images: [img("mechoui-1"), img("mechoui-2")],
    ingredients: ["Épaule d'agneau", "Cumin", "Ail", "Thym sauvage", "Poivrons grillés", "Huile d'olive de Kabylie"],
    allergens: [],
    serves: "2 personnes",
  },
  {
    slug: "tajine-zitoune",
    name: "Tajine Zitoune au Veau de Lait",
    shortName: "Tajine Zitoune",
    category: "plats",
    price: 2700,
    subtitle: "Mijoté réconfortant",
    description:
      "Médaillons de veau fondants, olives vertes de Sig dessalées à l'eau de source, carottes fondantes et réduction soyeuse au curcuma doux.",
    story:
      "Tajine du dimanche par excellence : médaillons de veau de lait mijotés avec des olives vertes de Sig dessalées à l'eau de source, carottes fondantes et une réduction soyeuse au curcuma et au citron.",
    origin: "Mijoté Réconfortant",
    locality: "Sig, Mascara",
    pairing: "Olives de Sig & curcuma",
    labels: ["terroir", "halal", "sans-gluten", "epice-doux"],
    tags: [
      { icon: "verified", label: "Halal Certifié" },
      { label: "Sans Gluten" },
    ],
    prepMinutes: 30,
    popularityBaseline: 3,
    images: [img("tajine-zitoune-1")],
    ingredients: ["Veau de lait", "Olives vertes de Sig", "Carottes", "Curcuma", "Citron", "Persil"],
    allergens: [],
    serves: "1 à 2 personnes",
  },
  // ---------------------------------------------------------------- Douceurs
  {
    slug: "makrout-el-louz-dziriettes",
    name: "Makrout El Louz & Dziriettes",
    shortName: "Makrout El Louz",
    category: "douceurs",
    price: 1600,
    subtitle: "Maison d'Alger",
    description:
      "Cœur amande fondante au zeste de citron vert glacé au sucre fin, et dziriettes travaillées en dentelle d'or.",
    story:
      "Notre coffret prestige réunit le makrout el louz, pâte d'amande fondante au zeste de citron vert glacée au sucre fin et à la fleur d'oranger de Blida, et les dziriettes, fleurs de pâte dentelées garnies d'amandes et nappées de miel.",
    badge: "6 Pièces",
    origin: "Atelier Sucre & Miel Pur",
    locality: "Casbah, Alger",
    pairing: "Coffret dégustation",
    unit: "Coffret",
    labels: ["vegetarien", "terroir", "signature"],
    tags: [
      { icon: "star", label: "100% Amandes Pures" },
      { icon: "eco", label: "Végétarien" },
    ],
    prepMinutes: 5,
    popularityBaseline: 8,
    images: [img("makrout-dziriettes-1"), img("makrout-dziriettes-2")],
    ingredients: ["Amandes", "Sucre glace", "Citron vert", "Fleur d'oranger", "Miel", "Farine"],
    allergens: ["Fruits à coque", "Gluten", "Œufs"],
    serves: "6 pièces",
  },
  {
    slug: "tcharek-samsa-miel",
    name: "Tcharek & Samsa au Miel",
    shortName: "Tcharek & Samsa",
    category: "douceurs",
    price: 1400,
    subtitle: "Feuilletage maison",
    description:
      "Cornes de gazelle sablées à la fleur d'oranger et triangles croustillants de samsa dorée aux amandes torréfiées.",
    story:
      "Tcharek el ariane sablés à la fleur d'oranger et samsa croustillantes aux amandes torréfiées, plongées dans un miel de jujubier encore tiède.",
    badge: "Miel Pur",
    origin: "Atelier Sucre & Miel Pur",
    locality: "Blida",
    pairing: "Miel de jujubier",
    unit: "Assortiment",
    labels: ["vegetarien", "terroir"],
    tags: [
      { icon: "eco", label: "Végétarien" },
      { icon: "star", label: "Miel de Jujubier" },
    ],
    prepMinutes: 5,
    popularityBaseline: 5,
    images: [img("tcharek-samsa-1"), img("tcharek-samsa-2")],
    ingredients: ["Amandes", "Feuilles de brick", "Miel de jujubier", "Fleur d'oranger", "Beurre"],
    allergens: ["Fruits à coque", "Gluten", "Lait"],
    serves: "8 pièces",
  },
  {
    slug: "mhalbi-fleur-oranger",
    name: "M'halbi à la Fleur d'Oranger",
    shortName: "M'halbi",
    category: "douceurs",
    price: 450,
    subtitle: "Dessert crème",
    description:
      "Crème onctueuse de riz parfumée à l'eau de fleur d'oranger pure et dessin de cannelle fine de Ceylan.",
    story:
      "Crème de riz onctueuse cuite lentement au lait entier, parfumée à l'eau de fleur d'oranger distillée et dessinée à la cannelle de Ceylan.",
    badge: "Fraîcheur",
    origin: "Atelier Sucre & Miel Pur",
    locality: "Alger",
    pairing: "Servi frais",
    unit: "1 Coupe",
    labels: ["vegetarien", "sans-gluten"],
    tags: [
      { icon: "eco", label: "Végétarien" },
      { label: "Sans Gluten" },
    ],
    prepMinutes: 5,
    popularityBaseline: 2,
    images: [img("mhalbi-1")],
    ingredients: ["Crème de riz", "Lait entier", "Fleur d'oranger", "Cannelle"],
    allergens: ["Lait"],
    serves: "1 coupe",
  },
  {
    slug: "brioche-mona",
    name: "Brioche Mona au Sucre Perlé",
    shortName: "Brioche Mona",
    category: "douceurs",
    price: 500,
    subtitle: "Boulangerie fine",
    description:
      "Mouna moelleuse traditionnelle dorée au four, parfumée au zeste d'agrumes de la Mitidja et anis vert.",
    story:
      "La mouna, brioche des goûters algérois, parfumée au zeste d'agrumes de la Mitidja et à l'anis vert, dorée au four et parsemée de sucre perlé.",
    badge: "Goûter d'Alger",
    origin: "Boulangerie Fine",
    locality: "Mitidja",
    pairing: "Parfait avec un thé",
    unit: "Individuelle",
    labels: ["vegetarien"],
    tags: [{ icon: "eco", label: "Végétarien" }],
    prepMinutes: 5,
    popularityBaseline: 1,
    images: [img("brioche-mona-1")],
    ingredients: ["Farine", "Œufs", "Beurre", "Zeste d'agrumes", "Anis vert", "Sucre perlé"],
    allergens: ["Gluten", "Œufs", "Lait"],
    serves: "1 personne",
  },
  {
    slug: "grand-plateau-patisseries",
    name: "Grand Plateau Pâtisseries Fines",
    shortName: "Douceurs Casbah",
    category: "douceurs",
    price: 2200,
    subtitle: "Haute confiserie",
    description:
      "6 chefs-d'œuvre de la Casbah : makrout el louz fondant, dziriettes aux amandes parfumées au citron vert, et m'hancha au miel de jujubier.",
    story:
      "Un plateau de six pièces d'exception façonnées à la main dans notre atelier : makrout el louz, dziriettes au citron vert et m'hancha au miel de jujubier pur.",
    badge: "Haute Confiserie",
    origin: "Haute Confiserie",
    locality: "Casbah, Alger",
    pairing: "6 pièces de dégustation",
    unit: "Plateau",
    labels: ["vegetarien", "terroir", "signature"],
    tags: [
      { icon: "star", label: "100% Amandes Pures" },
      { icon: "eco", label: "Végétarien" },
    ],
    prepMinutes: 5,
    popularityBaseline: 4,
    images: [img("grand-plateau-1"), img("grand-plateau-2")],
    ingredients: ["Amandes", "Miel de jujubier", "Citron vert", "Fleur d'oranger", "Farine"],
    allergens: ["Fruits à coque", "Gluten", "Œufs"],
    serves: "6 pièces",
  },
  // ---------------------------------------------------------------- Boissons
  {
    slug: "cherbet-citron-boufarik",
    name: "Cherbet Citron de Boufarik 1L",
    shortName: "Cherbet Citron",
    category: "boissons",
    price: 400,
    subtitle: "Rafraîchissement du terroir",
    description:
      "Citronnade traditionnelle aux zestes pressés et eau de fleur d'oranger fraîche, préparée à la commande.",
    story:
      "La cherbet de Boufarik, citronnade emblématique des soirées de Ramadan, préparée à la commande avec des citrons pressés, leurs zestes et une touche d'eau de fleur d'oranger.",
    origin: "Rafraîchissements du Terroir",
    locality: "Boufarik",
    pairing: "Servie bien fraîche",
    unit: "1 litre",
    labels: ["vegetarien", "sans-gluten", "terroir"],
    tags: [
      { icon: "eco", label: "Végétarien" },
      { label: "Sans Gluten" },
    ],
    prepMinutes: 5,
    popularityBaseline: 3,
    images: [],
    icon: "local_drink",
    ingredients: ["Citrons", "Sucre de canne", "Fleur d'oranger", "Eau de source"],
    allergens: [],
    serves: "2 à 4 verres",
  },
  {
    slug: "the-menthe-timimoun",
    name: "Thé à la Menthe de Timimoun",
    shortName: "Thé Menthe",
    category: "boissons",
    price: 250,
    subtitle: "Rafraîchissement du terroir",
    description: "Thé vert à la menthe douce de Timimoun, préparé à la commande et servi dans sa théière.",
    story:
      "Thé vert gunpowder infusé avec la menthe douce de Timimoun, sucré à votre convenance et servi dans une théière isotherme.",
    origin: "Rafraîchissements du Terroir",
    locality: "Timimoun",
    pairing: "Rituel de clôture",
    unit: "Théière",
    labels: ["vegetarien", "sans-gluten"],
    tags: [
      { icon: "eco", label: "Végétarien" },
      { label: "Sans Gluten" },
    ],
    prepMinutes: 5,
    popularityBaseline: 2,
    images: [],
    icon: "emoji_food_beverage",
    ingredients: ["Thé vert gunpowder", "Menthe de Timimoun", "Sucre"],
    allergens: [],
    serves: "2 verres",
  },
];
