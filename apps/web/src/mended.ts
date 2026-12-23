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

/** The pieces of the pages are not asked with `fetch`: read again those of this visit, so that the wrong ones are replaced. */
export const mendPieces = (failed: string) =>
  Promise.allSettled(
    [...new Set([...performance.getEntriesByType('resource').map((e) => e.name), ...(failed.match(/https?:\/\/\S+\.js/g) ?? [])])]
      .filter((url) => /\/assets\/[^/]+\.(js|css)$/.test(url))
      .map((url) => fetch(url)),
  );
