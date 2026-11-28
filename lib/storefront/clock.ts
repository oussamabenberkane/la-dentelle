/** Server-side "now" for request-time components (call after `connection()`); keeps `Date.now()` out of component bodies. */
export const requestNow = () => Date.now();
