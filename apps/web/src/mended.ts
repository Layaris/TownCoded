/**
 * The site answers an address it does not know with the page itself. A file asked for in the seconds in which a new version goes online
 * can get that answer, and files are kept by the browser for a year: that player would miss a tree, or a whole page, until next winter.
 * So a file that turns out to be a page is asked for again, past what the browser keeps.
 */
const FILE = /\/assets\/[^?#]+\.\w+(?:[?#]|$)/;

export function mended(ask: typeof fetch): typeof fetch {
  return async (input, init) => {
    const answer = await ask(input, init);
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const page = (r: Response) => !!r.headers.get('content-type')?.startsWith('text/html');
    if (!FILE.test(url) || !page(answer)) return answer;
    const again = await ask(url, { cache: 'reload', signal: init?.signal });
    return page(again) ? new Response(null, { status: 404 }) : again;
  };
}

const MODEL = /(\/assets\/[^?#]+\.glb)(?=[?#]|$)/;

/**
 * Cloudflare sends the models as they are, though packed they weigh two fifths less. The build leaves a packed copy near each (`x.glbz`,
 * see `packModels` in vite.config.ts): it is asked for first and opened here. If anything goes wrong the plain model is asked for.
 */
export function unpacked(ask: typeof fetch): typeof fetch {
  if (typeof DecompressionStream === 'undefined') return ask;
  return async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!MODEL.test(url)) return ask(input, init);
    const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
    try {
      const answer = await ask(url.replace(MODEL, '$1z'), { signal });
      if (answer.ok) {
        const file = await new Response(new Blob([await answer.arrayBuffer()]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
        return new Response(file, { headers: { 'content-type': 'model/gltf-binary', 'content-length': String(file.byteLength) } });
      }
    } catch (e) {
      if (signal?.aborted) throw e;
    }
    return ask(input, init);
  };
}

/** The pieces of the pages are not asked with `fetch`: read again those of this visit, so that the wrong ones are replaced. */
export const mendPieces = (failed: string) =>
  Promise.allSettled(
    [...new Set([...performance.getEntriesByType('resource').map((e) => e.name), ...(failed.match(/https?:\/\/\S+\.js/g) ?? [])])]
      .filter((url) => /\/assets\/[^/]+\.(js|css)$/.test(url))
      .map((url) => fetch(url)),
  );
