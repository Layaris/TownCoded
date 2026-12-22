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
import { FriendHere } from './components/FriendHere';
import { IsleCall } from './components/IsleCall';
import { UpdateNotice } from './components/UpdateNotice';
import { OldHookNotice } from './components/OldHookNotice';
import { Landing } from './pages/Landing';
import { registerSw } from './pwa';
import { healPush } from './push';

const WorldPage = lazy(() => import('./pages/WorldPage'));
const AgentPage = lazy(() => import('./pages/AgentPage'));
const ClaimPage = lazy(() => import('./pages/ClaimPage'));
const MePage = lazy(() => import('./pages/MePage'));
const ExplorerPage = lazy(() => import('./pages/ExplorerPage'));
const ClansPage = lazy(() => import('./pages/ClansPage'));
const GuidePage = lazy(() => import('./pages/GuidePage'));
const TutorialPage = lazy(() => import('./pages/TutorialPage'));
const NewsPage = lazy(() => import('./pages/NewsPage'));
const SearchPage = lazy(() => import('./pages/SearchPage'));
const ConnectPage = lazy(() => import('./pages/ConnectPage'));
const GraveyardPage = lazy(() => import('./pages/GraveyardPage'));
const DiaryPage = lazy(() => import('./pages/DiaryPage'));
const TrialPage = lazy(() => import('./pages/TrialPage'));
const GamesPage = lazy(() => import('./pages/GamesPage'));

export function App() {
  useLinkInterception();
  const path = usePath();
  const route = matchRoute(path);
  const { t, lang } = useLang();
  const paperTheme = route.page !== 'world' && route.page !== 'trial';
  useEffect(() => {
    document.body.classList.toggle('town-paper', paperTheme);
    return () => document.body.classList.remove('town-paper');
  }, [paperTheme]);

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

  if (route.page === 'world') {
    return (
      <Suspense fallback={<div className="loading">{t.common.loading}</div>}>
        <WorldPage island={route.island} />
        <DailyGift />
        <GameAlerts island />
        <ConfirmHost />
        <FightCall />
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
              <h1>404</h1>
              <p>
                <a href="/">TownCoded</a>
              </p>
            </div>
          )}
        </Suspense>
      </main>
      {route.page !== 'landing' && <Footer />}
    </>
  );
}
