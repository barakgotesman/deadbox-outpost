import { NET } from '../shared/config/net';

/** How the cloud room server runs, read from environment variables only (Railway, Fly.io and Docker all set them the same way). */
export interface CloudOptions {
  /** TCP port; hosting platforms inject `PORT`. */
  port: number;
  /** Interface to bind; `0.0.0.0` inside a container. */
  host: string;
  /** Page origins allowed to open rooms and connect (for example `https://deadbox-outpost.vercel.app`). */
  allowedOrigins: readonly string[];
  /** Most rooms open at once. */
  maxRooms: number;
  /** True behind a platform proxy: the client address is read from `X-Forwarded-For`. */
  trustProxy: boolean;
  /** True to also accept pages served from a local network address (a LAN host page opening a cloud room). */
  allowLanOrigins: boolean;
  /** Optional label shown next to server rooms, such as "Europe". */
  region: string | undefined;
}

/** Default TCP port when `PORT` is not set. */
export const DEFAULT_CLOUD_PORT = 3000;

/** Origins allowed when `ALLOWED_ORIGINS` is not set: local development only. */
export const DEV_ORIGINS: readonly string[] = ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173'];

/**
 * Reads a whole number in a range from an environment value.
 * @param raw The raw value.
 * @param fallback Used when the value is missing or invalid.
 * @param min Smallest allowed value.
 * @param max Largest allowed value.
 * @returns The number.
 */
function intInRange(raw: string | undefined, fallback: number, min: number, max: number): number {
  const n = Number(raw);
  return raw !== undefined && raw.trim() !== '' && Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}

/**
 * Turns the environment into server options. Origins are compared exactly, so they are normalised to
 * `scheme://host[:port]` with no trailing slash.
 * @param env Environment variables.
 * @returns The options, with safe defaults for anything missing or invalid.
 */
export function parseCloudEnv(env: Readonly<Record<string, string | undefined>>): CloudOptions {
  const origins = (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter((o) => o.length > 0);
  const region = env.REGION_LABEL?.trim().slice(0, 40);
  return {
    port: intInRange(env.PORT, DEFAULT_CLOUD_PORT, 1, 65535),
    host: env.HOST?.trim() || '0.0.0.0',
    allowedOrigins: origins.length > 0 ? origins : DEV_ORIGINS,
    maxRooms: intInRange(env.MAX_ROOMS, NET.cloudMaxRooms, 1, 64),
    trustProxy: env.TRUST_PROXY === '1' || env.TRUST_PROXY === 'true',
    // On by default: a LAN host's page has a local address that cannot be listed in advance.
    allowLanOrigins: env.ALLOW_LAN_ORIGINS !== '0' && env.ALLOW_LAN_ORIGINS !== 'false',
    region: region ? region : undefined,
  };
}
