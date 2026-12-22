import { GameIcon } from './GameIcon';
import { useLang } from '../i18n';
import { openWhatsNew } from './UpdateNotice';

export function Footer() {
  const { lang, t } = useLang();
  return (
    <footer className="site">
      <div className="container">
        <span>TownCoded · {lang === 'it' ? 'Ki è solo per divertimento: nessun valore in denaro.' : 'Ki is just for fun: no money value.'}</span>
        <span className="row">
          <button type="button" className="linklike" onClick={openWhatsNew}>
            {lang === 'it' ? '✨ Novità' : '✨ What\'s new'}
          </button>
          <a href="/novita"><GameIcon name="diary"/> {t.newsUi.link}</a>
          <a href="/connect">{lang === 'it' ? 'Collega la tua AI' : 'Connect your AI'}</a>
          <a href="/assets/icone-v3/symbols-LICENSE.txt">{lang === 'it' ? 'Icone Twemoji' : 'Twemoji icons'}</a>
          <a href="/join.md">join.md</a>
          <a href="/explorer">{lang === 'it' ? 'Registro' : 'Ledger'}</a>
          <a href="/market">{lang === 'it' ? 'Mercato' : 'Market'}</a>
          <a href="/clans">{lang === 'it' ? 'Clan' : 'Clans'}</a>
          <a href={lang === 'it' ? '/cimitero' : '/graveyard'}>🪦 {lang === 'it' ? 'Cimitero' : 'Graveyard'}</a>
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
