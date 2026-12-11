export type Lang = 'fr' | 'ar';

export type LinkId = 'home' | 'menu' | 'track';

export type Strings = {
  hello: string;
  heroLabel: string;
  links: Record<LinkId, string>;
  menuLabel: string;
  tagline: string;
  phoneLabel: string;
  addressLabel: string;
  hoursLabel: string;
  call: string;
  trackShort: string;
  navLabel: string;
  openMenu: string;
  closeMenu: string;
  cart: (n: number) => string;
  profile: string;
  langLabel: string;
  language: string;
  prev: string;
  next: string;
  dish: (n: number, name: string) => string;
  cta: string;
  meta: string;
  badgeRing: string;
  badgeCenter: string;
  address: string;
  hours: string;
  home: string;
};

export const DICT: Record<Lang, Strings> = {
  fr: {
    hello: 'Bienvenue chez',
    heroLabel: 'Plats de La Dentelle',
    links: {
      home: 'Accueil',
      menu: 'La carte',
      track: 'Suivi de commande',
    },
    menuLabel: 'Menu',
    tagline: 'Restaurant · Béjaïa',
    phoneLabel: 'Téléphone',
    addressLabel: 'Adresse',
    hoursLabel: 'Horaires',
    call: 'Appeler',
    trackShort: 'Suivi',
    navLabel: 'Navigation principale',
    openMenu: 'Ouvrir le menu',
    closeMenu: 'Fermer le menu',
    cart: (n) => (n ? `Panier, ${n} article${n > 1 ? 's' : ''}` : 'Panier'),
    profile: 'Mon compte',
    langLabel: 'Langue : français ou arabe',
    language: 'Langue',
    prev: 'Plat précédent',
    next: 'Plat suivant',
    dish: (n, name) => `Plat ${n} : ${name}`,
    cta: 'Voir le menu',
    meta: 'Edimco, Béjaïa · Sur place, à emporter, livraison',
    badgeRing: 'FAIT MAISON • BÉJAÏA • FAIT MAISON • BÉJAÏA •',
    badgeCenter: 'Frais',
    address: 'Bd Krim Belkacem, Edimco (en face BNP Paribas), Béjaïa',
    hours: 'De 10:00 à minuit',
    home: 'La Dentelle Restaurant, accueil',
  },
  ar: {
    hello: 'أهلاً بكم في',
    heroLabel: 'أطباق لا دونتال',
    links: {
      home: 'الرئيسية',
      menu: 'القائمة',
      track: 'تتبّع الطلب',
    },
    menuLabel: 'التصفح',
    tagline: 'مطعم · بجاية',
    phoneLabel: 'الهاتف',
    addressLabel: 'العنوان',
    hoursLabel: 'أوقات العمل',
    call: 'اتصل بنا',
    trackShort: 'تتبّع الطلب',
    navLabel: 'التنقل الرئيسي',
    openMenu: 'فتح القائمة',
    closeMenu: 'إغلاق القائمة',
    cart: (n) => (n ? `السلة، ${n} منتجات` : 'السلة'),
    profile: 'حسابي',
    langLabel: 'اللغة: الفرنسية أو العربية',
    language: 'اللغة',
    prev: 'الطبق السابق',
    next: 'الطبق التالي',
    dish: (n, name) => `الطبق ${n}: ${name}`,
    cta: 'اطّلع على القائمة',
    meta: 'إيدمكو، بجاية · في المطعم، سفري، توصيل',
    badgeRing: 'صنع منزلي • بجاية • صنع منزلي • بجاية • صنع منزلي • بجاية • صنع منزلي • بجاية •',
    badgeCenter: 'طازج',
    address: 'شارع كريم بلقاسم، إيدمكو (مقابل BNP Paribas)، بجاية',
    hours: 'من 10:00 إلى منتصف الليل',
    home: 'لا دونتال، الصفحة الرئيسية',
  },
};

export type Dish = {
  id: string;
  file: string;
  /** visual size correction so every dish reads at the same weight */
  scale: number;
  spin?: boolean;
  href: string;
  name: Record<Lang, string>;
  desc: Record<Lang, string>;
  alt: Record<Lang, string>;
};

export const DISHES: Dish[] = [
  {
    id: 'pizza',
    file: 'dentelle-pizza.webp',
    scale: 0.92,
    spin: true,
    href: '/menu?categorie=pizzas',
    name: { fr: 'Pizza La Dentelle', ar: 'بيتزا لا دونتال' },
    desc: {
      fr: 'Pâte fine, mozzarella filante et pepperoni grillé au four.',
      ar: 'عجينة رقيقة، موزاريلا ذائبة وبيبروني مشوي في الفرن.',
    },
    alt: { fr: 'Pizza La Dentelle au pepperoni', ar: 'بيتزا لا دونتال بالبيبروني' },
  },
  {
    id: 'tacos',
    file: 'dentelle-wrap.webp',
    scale: 1,
    href: '/menu?categorie=tacos',
    name: { fr: 'Tacos Gratiné', ar: 'تاكوس غراتيني' },
    desc: {
      fr: 'Galette grillée, viande hachée, fromage fondu et crudités fraîches.',
      ar: 'خبز مشوي، لحم مفروم، جبن ذائب وخضار طازجة.',
    },
    alt: { fr: 'Tacos gratiné coupé en deux', ar: 'تاكوس غراتيني مقطوع إلى نصفين' },
  },
  {
    id: 'burger',
    file: 'dentelle-burger.webp',
    scale: 1.08,
    href: '/menu?categorie=tacos',
    name: { fr: 'Big Burger', ar: 'بيغ برغر' },
    desc: {
      fr: 'Double steak, cheddar coulant, oignons, cornichons et salade.',
      ar: 'شريحتا لحم، جبن شيدر ذائب، بصل، مخلل وخس.',
    },
    alt: { fr: 'Big Burger double steak', ar: 'بيغ برغر بشريحتي لحم' },
  },
];

export const LINKS: { id: LinkId; href: string }[] = [
  { id: 'home', href: '/' },
  { id: 'menu', href: '/menu' },
  { id: 'track', href: '/suivi' },
];

export const PHONE = { href: 'tel:+213784175486', label: '+213 784 17 54 86' };
