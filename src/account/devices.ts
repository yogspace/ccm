import { browserLabel, deviceClass, osLabel } from "../stats/device-class";
import { deviceName, deviceProfile } from "../stats/visit-matrix";

/**
 * The devices an account was used on – as coarse as the statistics name
 * them (stats/device-class.ts): class, system and browser with their major
 * versions, and the day last seen. Nothing finer: no IP, no user agent, no
 * identifier – many devices share a profile, so it names a kind of device,
 * never the one. Noted when an account is made, logged into or visited
 * (server.ts), shown on the account in the admin (collections/accounts.ts)
 * and as totals in Analytics, where page views on such a profile are marked.
 *
 * Import-free apart from the statistics' own labels – the admin uses it too.
 */

/** Profiles an account keeps – the one seen longest ago makes room. */
export const ACCOUNT_DEVICES = 10;

export type AccountDevice = {
  /** mobile, tablet or desktop. */
  device: string;
  /** “iOS 18”. */
  os: string;
  /** “Safari 18”. */
  browser: string;
  /** The day last seen (UTC, “2026-11-29”) – no time of day. */
  seen: string;
};

const isLabel = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= 80;

export const isAccountDevice = (value: unknown): value is AccountDevice => {
  const device = value as AccountDevice;
  return (
    isLabel(device?.device) &&
    isLabel(device.os) &&
    isLabel(device.browser) &&
    typeof device.seen === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(device.seen)
  );
};

/** An account's devices as stored – anything else dropped. */
export const accountDevices = (stored: unknown): AccountDevice[] =>
  Array.isArray(stored) ? stored.filter(isAccountDevice) : [];

/** The day of a moment, as an account keeps it. */
export const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);

/** The device a request came from – read from its user agent, then dropped. */
export const deviceOf = (
  userAgent: string,
  at = Date.now()
): AccountDevice => ({
  device: deviceClass(userAgent),
  os: osLabel(userAgent),
  browser: browserLabel(userAgent),
  seen: dayOf(at),
});

/** A device's profile as the statistics name it: “mobile · iOS 18 · Safari 18”. */
export const profileOf = (device: AccountDevice) => deviceName(device);

/**
 * The devices with `seen` among them: its profile with its day, the newest
 * first, at most ACCOUNT_DEVICES. Null if nothing changes – that profile was
 * seen that day already: at most one write a day per profile.
 */
export const withDevice = (
  stored: unknown,
  seen: AccountDevice
): AccountDevice[] | null => {
  const devices = accountDevices(stored);
  const profile = profileOf(seen);
  if (devices.some((d) => profileOf(d) === profile && d.seen >= seen.seen)) {
    return null;
  }
  return [seen, ...devices.filter((d) => profileOf(d) !== profile)]
    .sort((a, b) => b.seen.localeCompare(a.seen))
    .slice(0, ACCOUNT_DEVICES);
};

/** The accounts' devices as totals – no account apart from another. */
export type AccountDeviceTotals = {
  /** Profile → how many accounts were used on it. */
  profiles: Map<string, number>;
  /** Class → how many accounts were used on one; one on two counts in both. */
  classes: Map<string, number>;
  /** Accounts with a device noted – older ones note theirs at the next visit. */
  accounts: number;
};

export const deviceTotals = (stored: unknown[]): AccountDeviceTotals => {
  const profiles = new Map<string, number>();
  const classes = new Map<string, number>();
  const bump = (map: Map<string, number>, key: string) =>
    map.set(key, (map.get(key) ?? 0) + 1);
  let accounts = 0;
  for (const list of stored) {
    const devices = accountDevices(list);
    if (devices.length === 0) continue;
    accounts++;
    // Counted as the statistics show profiles – without the browser's version.
    for (const profile of new Set(devices.map(deviceProfile))) {
      bump(profiles, profile);
    }
    for (const kind of new Set(devices.map((d) => d.device))) {
      bump(classes, kind);
    }
  }
  return { profiles, classes, accounts };
};
