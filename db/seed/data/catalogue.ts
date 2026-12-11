/** Categories and labels of the real menu. Order = `sort`. */

export const CATEGORIES = [
  { id: "pizzas", nameAr: "بيتزا", name: "Pizzas", short: "Pizzas", icon: "local_pizza" },
  { id: "tacos", nameAr: "تاكوس", name: "Tacos", short: "Tacos", icon: "kebab_dining" },
  { id: "burgers", nameAr: "برغر", name: "Burgers", short: "Burgers", icon: "fastfood" },
  { id: "poutines", nameAr: "بوتين", name: "Poutines", short: "Poutines", icon: "set_meal" },
  { id: "sandwichs", nameAr: "ساندويتشات", name: "Sandwichs", short: "Sandwichs", icon: "lunch_dining" },
  { id: "makloub", nameAr: "مقلوب", name: "Makloub", short: "Makloub", icon: "bakery_dining" },
] as const;

export const LABELS = [
  { id: "vegetarien", name: "Végétarien", nameAr: "نباتي", tone: "tint" },
  { id: "signature", name: "Recette maison", nameAr: "وصفة الدار", tone: "signature", icon: "star" },
] as const;
