/**
 * Text that reads left to right inside any page, e.g. "2026-12-24 04:03 UTC":
 * in a Hebrew sentence the browser would otherwise show "UTC 04:03 2026-12-24".
 */
export const ltr = (text: string) => `\u2066${text}\u2069`;

/** A UTC time as the metrics pages show it: 2026-12-24 04:03 UTC. */
export const utcTime = (iso: string) => ltr(`${iso.slice(0, 16).replace('T', ' ')} UTC`);
