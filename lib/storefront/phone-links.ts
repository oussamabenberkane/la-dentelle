/** `tel:` target from a display number like "+213 (0) 23 54 88 90" (the "(0)" trunk digit is dropped). */
export const telHref = (phone: string) => `tel:${phone.replace(/\(0\)/g, "").replace(/[^\d+]/g, "")}`;

/** `wa.me` link from a display number (international digits only, no "+" and no trunk 0). */
export const whatsappHref = (phone: string) => `https://wa.me/${phone.replace(/\(0\)/g, "").replace(/[^\d]/g, "")}`;
