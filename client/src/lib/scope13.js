import { contact } from '../config/content';

// Public-facing store details for SCOPE 13. The admin panel keeps reading the untouched server data;
// only the storefront gets the SCOPE 13 contact block and a map built from the same address.
// Google resolves the written address to different places from one load to the next, so the map uses fixed coordinates:
// the middle of Ismailpuram 12th Street (read off Google's map; the door itself may be some metres along the street).
// If the owner has set an exact pin in the admin (store.location), that pin wins.
const STREET_PIN = { lat: 9.92017, lng: 78.13161 };
export function publicSite(d) {
  if (typeof location !== 'undefined' && location.pathname.startsWith('/admin')) return d;
  const pin = d.store?.location || STREET_PIN;
  const q = encodeURIComponent(`${pin.lat},${pin.lng}`);
  const ig = contact.instagram;
  return {
    ...d,
    store: { ...(d.store || {}), hours: null, name: contact.name, owner: contact.owner, phone: contact.phone, email: contact.email, address: contact.address },
    social: { ...(d.social || {}), instagram: { ...(d.social?.instagram || {}), url: ig.url, handle: ig.handle.replace(/^@/, '') }, links: [] },
    map: {
      embedUrl: `https://www.google.com/maps?q=${q}&z=17&output=embed`,
      directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${q}`,
      placeUrl: `https://www.google.com/maps/search/?api=1&query=${q}`,
    },
  };
}
