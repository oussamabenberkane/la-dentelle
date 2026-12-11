/**
 * The restaurant's real menu, transcribed from the "Menu" highlight of @la_dentelle_restaurant.
 * Only names and prices are published there: descriptions stay minimal and ingredients / allergens
 * stay empty until the restaurant provides them. Order in this array = `sort`.
 */

export interface SeedProduct {
  slug: string;
  name: string;
  shortName: string;
  /** Category id (slug). */
  category: string;
  price: number;
  sizes: { id: string; label: string; price: number }[];
  description: string;
  badge?: string;
  labels: string[];
  popularityBaseline: number;
  images: string[];
  icon: string;
}

const slugOf = (name: string) =>
  name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

type Extra = Partial<Pick<SeedProduct, "badge" | "labels" | "popularityBaseline" | "images">>;

function dish(category: string, icon: string, name: string, shortName: string, price: number, description: string, extra: Extra = {}): SeedProduct {
  const slug = slugOf(name);
  // Stock photos (credits in public/images/CREDITS.md); poutines override this with the restaurant's own.
  return { slug, name, shortName, category, price, sizes: [], description, labels: [], popularityBaseline: 0, images: [`/images/menu/${slug}.jpg`], icon, ...extra };
}

function pizza(name: string, shortName: string, [l, xl, xxl]: [number, number, number], description: string, extra: Extra = {}): SeedProduct {
  return {
    ...dish("pizzas", "local_pizza", name, shortName, l, description, extra),
    sizes: [
      { id: "l", label: "L", price: l },
      { id: "xl", label: "XL", price: xl },
      { id: "xxl", label: "XXL", price: xxl },
    ],
  };
}

const sandwich = (name: string, short: string, price: number, text: string, extra?: Extra) => dish("sandwichs", "lunch_dining", name, short, price, text, extra);
const burger = (name: string, short: string, price: number, text: string, extra?: Extra) => dish("burgers", "fastfood", name, short, price, text, extra);
const tacos = (name: string, short: string, price: number, text: string, extra?: Extra) => dish("tacos", "kebab_dining", name, short, price, text, extra);
const makloub = (name: string, short: string, price: number, text: string, extra?: Extra) => dish("makloub", "bakery_dining", name, short, price, text, extra);
const poutine = (name: string, short: string, price: number, text: string, extra: Extra = {}) =>
  dish("poutines", "set_meal", name, short, price, text, { images: ["/images/restaurant/poutine.jpg"], ...extra });

export const PRODUCTS: SeedProduct[] = [
  pizza("Pizza Margherita", "Margherita", [400, 800, 1200], "La classique, en trois tailles.", { labels: ["vegetarien"], popularityBaseline: 8 }),
  pizza("Pizza Végétarienne", "Végétarienne", [450, 850, 1200], "La pizza aux légumes.", { labels: ["vegetarien"] }),
  pizza("Pizza Orientale", "Orientale", [450, 850, 1200], "La pizza aux saveurs orientales."),
  pizza("Pizza Thon", "Thon", [450, 850, 1200], "La pizza au thon.", { popularityBaseline: 6 }),
  pizza("Pizza Provençale", "Provençale", [500, 900, 1300], "La pizza à la provençale."),
  pizza("Pizza Champignons", "Champignons", [500, 900, 1250], "La pizza aux champignons."),
  pizza("Pizza Dinde Fumée", "Dinde fumée", [500, 900, 1300], "La pizza à la dinde fumée."),
  pizza("Pizza Saumon", "Saumon", [800, 1500, 1900], "La pizza au saumon."),
  pizza("Pizza Crevettes", "Crevettes", [1000, 1900, 2200], "La pizza aux crevettes."),
  pizza("Pizza 4 Saisons", "4 saisons", [800, 1600, 1800], "La pizza quatre saisons.", { popularityBaseline: 5 }),
  pizza("Pizza 4 Fromages", "4 fromages", [800, 1600, 1900], "La pizza aux quatre fromages.", { popularityBaseline: 7 }),
  pizza("Pizza Catalonia", "Catalonia", [900, 1700, 2500], "La pizza Catalonia."),
  pizza("Pizza Boisée", "Boisée", [600, 1000, 1300], "La pizza boisée."),
  pizza("Pizza 3 Fromages", "3 fromages", [650, 1300, 1500], "La pizza aux trois fromages."),
  pizza("Pizza La Dentelle", "La Dentelle", [1000, 2000, 2800], "La pizza signature de la maison.", { badge: "Signature", labels: ["signature"], popularityBaseline: 10 }),

  sandwich("Sandwich Kebda (Foie)", "Kebda", 400, "Sandwich au foie.", { popularityBaseline: 4 }),
  sandwich("Sandwich Mariné", "Mariné", 350, "Sandwich à la viande marinée."),
  sandwich("Sandwich Américain", "Américain", 400, "Sandwich à l'américaine."),
  sandwich("Sandwich Mexicain", "Mexicain", 400, "Sandwich à la mexicaine."),
  sandwich("Sandwich Viande Hachée", "Viande hachée", 400, "Sandwich à la viande hachée."),

  poutine("Poutine Poulet", "Poulet", 500, "Frites dorées, sauce généreuse, poulet et fromage fondant.", { popularityBaseline: 9 }),
  poutine("Poutine Viande Hachée", "Viande hachée", 600, "Frites dorées, sauce généreuse, viande hachée et fromage fondant.", { images: ["/images/menu/poutine-viande-hachee.jpg"] }),
  poutine("Poutine Mixte", "Mixte", 700, "Frites dorées, sauce généreuse, poulet, viande hachée et fromage fondant.", { images: ["/images/menu/poutine-mixte.jpg"], popularityBaseline: 7 }),

  burger("Burger Chicken", "Chicken", 300, "Burger au poulet.", { popularityBaseline: 5 }),
  burger("Burger Viande Hachée", "Viande hachée", 350, "Burger à la viande hachée."),
  burger("Big Burger", "Big Burger", 450, "Le grand burger de la maison.", { popularityBaseline: 6 }),

  tacos("Tacos Chicken", "Chicken", 450, "Tacos au poulet.", { popularityBaseline: 8 }),
  tacos("Tacos Viande Hachée", "Viande hachée", 550, "Tacos à la viande hachée."),
  tacos("Tacos Pané", "Pané", 550, "Tacos au poulet pané."),
  tacos("Tacos Crispy", "Crispy", 550, "Tacos au poulet croustillant."),
  tacos("Tacos Mixte", "Mixte", 600, "Tacos au poulet et à la viande hachée.", { popularityBaseline: 6 }),
  tacos("Tacos Gratiné", "Gratiné", 800, "Tacos gratiné au fromage.", { popularityBaseline: 5 }),

  makloub("Makloub Poulet", "Poulet", 450, "Makloub au poulet.", { popularityBaseline: 4 }),
  makloub("Makloub Viande Hachée", "Viande hachée", 500, "Makloub à la viande hachée."),
  makloub("Makloub Mixte", "Mixte", 600, "Makloub au poulet et à la viande hachée."),
  makloub("Makloub du Chef", "Du chef", 700, "La recette du chef.", { badge: "Du chef", labels: ["signature"] }),
];
