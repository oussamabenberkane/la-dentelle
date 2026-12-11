/** Categories and labels of the real menu. Order = `sort`. */

export const CATEGORIES = [
  { id: "pizzas", name: "Pizzas", short: "Pizzas", icon: "local_pizza" },
  { id: "tacos", name: "Tacos", short: "Tacos", icon: "kebab_dining" },
  { id: "burgers", name: "Burgers", short: "Burgers", icon: "fastfood" },
  { id: "poutines", name: "Poutines", short: "Poutines", icon: "set_meal" },
  { id: "sandwichs", name: "Sandwichs", short: "Sandwichs", icon: "lunch_dining" },
  { id: "makloub", name: "Makloub", short: "Makloub", icon: "bakery_dining" },
] as const;

export const LABELS = [
  { id: "vegetarien", name: "Végétarien", tone: "tint" },
  { id: "signature", name: "Recette maison", tone: "signature", icon: "star" },
] as const;
