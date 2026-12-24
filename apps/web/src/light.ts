/**
 * The picture as the players get it: the build leaves a WebP near every PNG of the assets, five times lighter (`lighten` in vite.config.ts).
 * In development, in the tests and in the scripts it is the PNG that is in the repository.
 */
export const light = (png: string) => (import.meta.env.PROD ? png.replace(/\.png$/, '.webp') : png);
