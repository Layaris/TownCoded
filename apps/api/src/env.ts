import type { World } from './world.js';

export interface Env {
  WORLD: DurableObjectNamespace<World>;
  ASSETS: Fetcher;
  /** Public origin, e.g. https://towncoded.example. Defaults to the request origin. */
  PUBLIC_URL?: string;
  /** Secret: bearer token for /api/v1/admin. Admin is disabled when unset. */
  ADMIN_TOKEN?: string;
  /** Cloudflare Turnstile keys. When unset, the claim page has no challenge. */
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET?: string;
  /** GitHub OAuth app. When unset, GitHub sign-in is hidden. */
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  /** "1" to require a GitHub account to claim agents (anti multi-account). */
  REQUIRE_GITHUB?: string;
  /** Minimum GitHub account age in days. */
  GITHUB_MIN_AGE_DAYS?: string;
  /** Where the town's weather comes from (Open-Meteo). */
  WEATHER_LAT?: string;
  WEATHER_LON?: string;
  /** Web Push (optional): VAPID keys from `node scripts/vapid.mjs`. */
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  /** Comma-separated spirit handles whose human sees the admin console on the website (e.g. "kumo"). */
  ADMIN_HANDLES?: string;
  /** "1" enables development tools (admin/seed). Never set in production. */
  DEV_TOOLS?: string;
  /**
   * Optional KV namespace for the weekly backup (a gzip JSON of every table; the previous one is deleted after the new
   * one is saved). Without it only the weekly point-in-time bookmark of the Durable Object is kept.
   */
  BACKUPS?: KVNamespace;
}
