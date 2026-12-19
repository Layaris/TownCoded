import { RULES, type SeasonTheme } from './rules.js';

/** Closed vocabularies only. No player text enters the public festival display. */
export const LIGHTS = ['peach', 'lagoon', 'iris'] as const;
export type Light = (typeof LIGHTS)[number];
export const LANTERN_PALETTES: Record<Light, [string, string, string]> = {
  peach: ['#ff8875', '#ffcd69', '#fff0b9'],
  lagoon: ['#45d9c3', '#83c6ed', '#f5ecac'],
  iris: ['#bda0ff', '#ff99c1', '#fff2de'],
};
export const HOSTS = ['suzu', 'ren', 'nami', 'kumo'] as const;
export type Host = (typeof HOSTS)[number];
export const PRINTS = ['waves', 'peaks', 'petals', 'stars'] as const;
export type Print = (typeof PRINTS)[number];
export const FAIR_GOALS = [1, 4, 12, 24] as const;
export function festivalHost(day: string, island: number): Host {
  return HOSTS[(Math.floor(Date.parse(day) / 86400000) + island) % HOSTS.length]!;
}
export function fairLevel(points: number) {
  return FAIR_GOALS.filter((goal) => points >= goal).length;
}
export function voteWinner(votes: Record<Light, number>, island: number): Light {
  const start = island % LIGHTS.length;
  const order = [...LIGHTS.slice(start), ...LIGHTS.slice(0, start)];
  return order.reduce((a, b) => (votes[b] > votes[a] ? b : a));
}
export interface FairView {
  island: number;
  host: Host;
  day: string;
  season: number;
  theme: SeasonTheme;
  endsAt: number;
  nextHost: number;
  nextVote: number;
  votes: Record<Light, number>;
  palette: Light;
  points: number;
}
export interface Passport extends FairView {
  helped: boolean;
  days: number;
  marks: Host[];
  choice: Light | null;
  team: string | null;
  band: number;
}
export type Standing = { place: number; name: string; points: number };
export type FestivalTable = {
  season: number;
  teams: Standing[];
  bands: Standing[][];
};
export const PHASES = ['mist', 'thunder', 'ember'] as const;
export function raidPhase(damage: number, hp: number) {
  return PHASES[Math.min(2, Math.floor((Math.max(0, damage) * 3) / Math.max(1, hp)))]!;
}
export function raidHelp(phase: (typeof PHASES)[number]) {
  return RULES.raidSupplies[phase];
}
