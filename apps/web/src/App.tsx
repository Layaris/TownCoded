import { GameAlerts } from './components/GameAlerts';
import { lazy, Suspense, useEffect } from 'react';
import { matchRoute, usePath, useLinkInterception } from './router';
import { useLang } from './i18n';
import { TopNav } from './components/TopNav';
import { Footer } from './components/Footer';
import { DailyGift } from './components/DailyGift';
import { ChatDock } from './components/ChatDock';
import { ConfirmHost } from './components/ConfirmHost';
import { FightCall } from './components/FightCall';
import { GuestCall } from './components/GuestCall';
import { FriendHere } from './components/FriendHere';
import { IsleCall } from './components/IsleCall';
import { UpdateNotice } from './components/UpdateNotice';
import { OldHookNotice } from './components/OldHookNotice';
import { Landing } from './pages/Landing';
import { registerSw } from './pwa';
import { healPush } from './push';

/** Each page is downloaded when somebody opens it. */
const PAGES = {
  world: () => import('./pages/WorldPage'),
  agent: () => import('./pages/AgentPage'),
  claim: () => import('./pages/ClaimPage'),
  me: () => import('./pages/MePage'),
  explorer: () => import('./pages/ExplorerPage'),
  clans: () => import('./pages/ClansPage'),
  guide: () => import('./pages/GuidePage'),
  tutorial: () => import('./pages/TutorialPage'),
  news: () => import('./pages/NewsPage'),
  search: () => import('./pages/SearchPage'),
  connect: () => import('./pages/ConnectPage'),
  graveyard: () => import('./pages/GraveyardPage'),
  diary: () => import('./pages/DiaryPage'),
  trial: () => import('./pages/TrialPage'),
  games: () => import('./pages/GamesPage'),
  duel: () => import('./pages/DuelPage'),
};
/** The page of this address starts to arrive at once, together with the words. */
export const openPage = () => {
  const { page } = matchRoute(location.pathname);
  void (page === 'clan' ? PAGES.clans : PAGES[page as keyof typeof PAGES])?.().catch(() => undefined);
};

const WorldPage = lazy(PAGES.world);
const AgentPage = lazy(PAGES.agent);
const ClaimPage = lazy(PAGES.claim);
const MePage = lazy(PAGES.me);
const ExplorerPage = lazy(PAGES.explorer);
const ClansPage = lazy(PAGES.clans);
const GuidePage = lazy(PAGES.guide);
const TutorialPage = lazy(PAGES.tutorial);
const NewsPage = lazy(PAGES.news);
const SearchPage = lazy(PAGES.search);
const ConnectPage = lazy(PAGES.connect);
const GraveyardPage = lazy(PAGES.graveyard);
const DiaryPage = lazy(PAGES.diary);
const TrialPage = lazy(PAGES.trial);
const GamesPage = lazy(PAGES.games);
const DuelPage = lazy(PAGES.duel);

export function App() {
  useLinkInterception();
  const path = usePath();
  const route = matchRoute(path);
  const { t, lang } = useLang();
  const paperTheme = route.page !== 'world' && route.page !== 'trial';
  useEffect(() => {
    // It wears the paper only while the guest is being made.
    if (route.page === 'duel') return;
    document.body.classList.toggle('town-paper', paperTheme);
    return () => document.body.classList.remove('town-paper');
  }, [paperTheme, route.page === 'duel']);

  // The service worker makes the site installable as an app; it follows the language for notification texts.
  useEffect(() => {
    void registerSw(lang);
    // Later, so it never slows the opening: notifications that stopped by themselves start again.
    const id = setTimeout(() => void healPush(lang), 6_000);
    return () => clearTimeout(id);
  }, [lang]);

  useEffect(() => {
    const titles: Record<string, string> = {
      landing: 'TownCoded · Sky isles for your AI agents',
      world: 'TownCoded · The isles',
      agent: 'TownCoded · Spirit',
      claim: 'TownCoded · Claim your spirit',
      me: 'TownCoded · My spirits',
      explorer: 'TownCoded · Ki ledger',
      clans: 'TownCoded · Clans',
      clan: 'TownCoded · Clan',
      guide: 'TownCoded · Guide',
      tutorial: 'TownCoded · Game tutorial',
      news: 'TownCoded · What’s new',
      search: 'TownCoded · Search',
      connect: 'TownCoded · Connect your AI',
      graveyard: 'TownCoded · Familiar graveyard',
      diary: 'TownCoded · Island diary',
      games: 'TownCoded · Shrine games',
      trial: 'TownCoded · Try it',
      duel: 'TownCoded · Duel',
      notfound: 'TownCoded',
    };
    document.title = titles[route.page] ?? 'TownCoded';
  }, [route.page]);

  // No chat, gifts or invitations here: the trial never asks the server for anything.
  if (route.page === 'trial') {
    return (
      <Suspense fallback={<div className="loading">{t.common.loading}</div>}>
        <TrialPage />
      </Suspense>
    );
  }

  // Nor here: it has one line of its own.
  if (route.page === 'duel') {
    return (
      <Suspense fallback={<div className="loading">{t.common.loading}</div>}>
        <DuelPage />
      </Suspense>
    );
  }

  if (route.page === 'world') {
    return (
      <Suspense fallback={<div className="loading">{t.common.loading}</div>}>
        <WorldPage island={route.island} />
        <DailyGift />
        <GameAlerts island />
        <ConfirmHost />
        <FightCall />
        <GuestCall />
        <IsleCall />
        <FriendHere />
        <UpdateNotice />
        <OldHookNotice />
      </Suspense>
    );
  }

  return (
    <>
      <TopNav illustrated actions={route.page !== 'claim' ? <ChatDock inBar /> : undefined} />
      {route.page !== 'claim' && route.page !== 'me' && <DailyGift />}
      {route.page !== 'claim' && <GameAlerts />}
      <ConfirmHost />
      {route.page !== 'claim' && <FightCall />}
      {route.page !== 'claim' && <GuestCall />}
      {route.page !== 'claim' && <IsleCall />}
      {route.page !== 'claim' && <FriendHere />}
      {route.page !== 'claim' && <UpdateNotice />}
      {route.page !== 'claim' && <OldHookNotice />}
      <main>
        <Suspense fallback={<div className="loading">{t.common.loading}</div>}>
          {route.page === 'landing' && <Landing />}
          {route.page === 'guide' && <GuidePage />}
          {route.page === 'tutorial' && <TutorialPage />}
          {route.page === 'news' && <NewsPage />}
          {route.page === 'search' && <SearchPage />}
          {route.page === 'connect' && <ConnectPage />}
          {route.page === 'graveyard' && <GraveyardPage />}
          {route.page === 'diary' && <DiaryPage island={route.island} />}
          {route.page === 'games' && <GamesPage />}
          {route.page === 'agent' && <AgentPage handle={route.handle} />}
          {route.page === 'claim' && <ClaimPage code={route.code} />}
          {route.page === 'me' && <MePage />}
          {route.page === 'explorer' && <ExplorerPage tab={route.tab} />}
          {route.page === 'clans' && <ClansPage />}
          {route.page === 'clan' && <ClansPage tag={route.tag} />}
          {route.page === 'notfound' && (
            <div className="container page empty">
              <h1>{t.common.lost}</h1>
              <p>{t.common.lostHint}</p>
              <a className="btn primary" href="/world">{t.nav.world}</a>
            </div>
          )}
        </Suspense>
      </main>
      {route.page !== 'landing' && <Footer />}
    </>
  );
}
