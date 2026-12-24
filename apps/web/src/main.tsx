import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { App, openPage } from './App';
import { LangProvider, initialLang, loadWords, strings } from './i18n';
import { ThemeProvider } from './theme';
import './styles.css';
import './town-paper.css';
import './theme-dark.css';
import { mended, mendPieces, unpacked } from './mended';
import { watchPresses } from './pressed';

watchPresses();
window.fetch = mended(window.fetch.bind(window));
if (import.meta.env.PROD) window.fetch = unpacked(window.fetch);

const RELOADED = 'tc_reloaded_after_deploy';

// After a deploy, a tab opened earlier asks for page pieces that no longer exist.
// Reload once to get the new version instead of showing a blank page.
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  try {
    if (sessionStorage.getItem(RELOADED)) return;
    sessionStorage.setItem(RELOADED, '1');
  } catch {
    // storage blocked: still try one reload
  }
  // Waits a little for the pieces the browser keeps wrongly, never for a slow network.
  void Promise.race([mendPieces(String(event.payload)), new Promise((done) => setTimeout(done, 4000))]).then(() => location.reload());
});
setTimeout(() => {
  try {
    sessionStorage.removeItem(RELOADED);
  } catch {
    // ignore
  }
}, 10_000);

/** Never a blank page: if something breaks, say so and offer a reload. */
class Crash extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  render() {
    if (!this.state.broken) return this.props.children;
    const it = (() => {
      try {
        return (localStorage.getItem('tc_lang') ?? navigator.language).toLowerCase().startsWith('it');
      } catch {
        return false;
      }
    })();
    const t = strings(it ? 'it' : 'en').crash;
    return (
      <div className="container page stack" style={{ maxWidth: 520, gap: 12 }}>
        <h1 style={{ marginBottom: 0 }}>🌧 {t.title}</h1>
        <p className="dim" style={{ margin: 0 }}>{t.body}</p>
        <button className="btn primary" onClick={() => location.reload()}>
          {t.reload}
        </button>
      </div>
    );
  }
}

openPage();
const lang = initialLang();
// The other language is better than a blank page.
void loadWords(lang)
  .catch(() => loadWords(lang === 'it' ? 'en' : 'it'))
  .then(() =>
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <Crash>
          <LangProvider>
            <ThemeProvider>
              <App />
            </ThemeProvider>
          </LangProvider>
        </Crash>
      </StrictMode>,
    ),
  );
