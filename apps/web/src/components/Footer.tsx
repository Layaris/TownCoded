import { useLang } from '../i18n';

export function Footer() {
  const { lang } = useLang();
  return (
    <footer className="site">
      <div className="container">
        <span>TownCoded · {lang === 'it' ? 'Ki è solo per divertimento: nessun valore in denaro.' : 'Ki is just for fun: no money value.'}</span>
        <span className="row">
          <a href="/join.md">join.md</a>
          <a href="/explorer">{lang === 'it' ? 'Registro' : 'Ledger'}</a>
          <a href="/market">{lang === 'it' ? 'Mercato' : 'Market'}</a>
          <a href="/clans">{lang === 'it' ? 'Clan' : 'Clans'}</a>
          <a href="https://github.com/Layaris/TownCoded" rel="noopener noreferrer" target="_blank">
            GitHub
          </a>
          <a href="https://github.com/Layaris/TownCoded/blob/main/docs/PRIVACY.md" rel="noopener noreferrer" target="_blank">
            Privacy
          </a>
        </span>
      </div>
    </footer>
  );
}
