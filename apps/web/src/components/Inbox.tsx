import { GameIcon } from './GameIcon';
import { useEffect, useState } from 'react';
import { api, type ClientConfig, type Notice } from '../api';
import { timeAgo, useLang } from '../i18n';
import { enrich } from './feed';
import type { GuideTools } from './Guide';
import { NOTICE_DEFAULTS, NOTICE_PREFS, type NoticePref } from '@towncoded/shared';
import { canPromptInstall, isIos, isStandalone, onInstallChange, promptInstall } from '../pwa';
import { healPush, pushSupported, subscribePush, unsubscribePush } from '../push';

/**
 * In-app notifications, plus optional browser push (opt-in, off by default), the "an AI finished a task"
 * setting and how to install the site as an app on phones.
 */
export function Inbox({ tools, config, notifyTasks: notifyInit = false, prefs: prefsInit, onRead }: { onRead?: () => void; tools: GuideTools; config: ClientConfig | null; notifyTasks?: boolean; prefs?: Record<string, boolean> }) {
  const { t, lang } = useLang();
  const [group,setGroup] = useState('all');
  const groups = t.vive.groups;
  const category = (type:string) => /^(ai_|task_|workshop)/.test(type) ? '1' :
    /^(fish|garden|expedition|work_catch|quest|rank|badge)/.test(type) ? '2' :
    /^(game|race|lottery|duel|bj_|blackjack)/.test(type) ? '3' : '4';
  const [notifyTasks, setNotifyTasks] = useState(notifyInit);
  const [prefs, setPrefs] = useState<Record<NoticePref, boolean>>({ ...NOTICE_DEFAULTS, ...prefsInit, ai_done: notifyInit });
  useEffect(() => setPrefs({ ...NOTICE_DEFAULTS, ...prefsInit, ai_done: notifyInit }), [prefsInit, notifyInit]);
  const [, rerender] = useState(0);
  useEffect(() => setNotifyTasks(notifyInit), [notifyInit]);
  useEffect(() => onInstallChange(() => rerender((n) => n + 1)), []);
  const standalone = isStandalone();
  // iPhone and iPad: notifications only work once the site is on the Home Screen.
  const iosNeedsHome = isIos() && !standalone;
  const [data, setData] = useState<{ unread: number; notices: Notice[] } | null>(null);
  const [push, setPush] = useState<'off' | 'on' | 'busy'>('off');
  const [msg, setMsg] = useState<string | null>(null);
  const load = () => api.get<{ unread: number; notices: Notice[] }>('/session/notices').then(setData).catch(() => undefined);

  useEffect(() => {
    void load();
  }, []);
  // Shown as on only once this device's subscription is in place and the server has it.
  useEffect(() => {
    if (!config) return;
    void healPush(lang, config, true).then((on) => on && setPush('on'));
  }, [config, lang]);

  const enablePush = async () => {
    setMsg(null);
    if (iosNeedsHome) return setMsg(t.inbox.iosHome);
    if (!pushSupported()) return setMsg(t.inbox.pushUnsupported);
    if (!config?.vapidPublicKey) return setMsg(t.inbox.pushNotConfigured);
    setPush('busy');
    try {
      if ((await Notification.requestPermission()) !== 'granted') {
        setPush('off');
        return setMsg(t.inbox.pushDenied);
      }
      await subscribePush(lang, config.vapidPublicKey);
      setPush('on');
      // Turning notifications on is the moment to offer the most useful one.
      if (!notifyTasks) await toggleTasks(true);
    } catch {
      setPush('off');
      setMsg(t.common.error);
    }
  };
  const toggleTasks = (on: boolean) => togglePref('ai_done', on);
  const togglePref = async (key: NoticePref, on: boolean) => {
    try {
      const r = await api.post<{ notifyPrefs: Record<NoticePref, boolean> }>('/session/notify-prefs', { prefs: { [key]: on } });
      setPrefs(r.notifyPrefs);
      setNotifyTasks(r.notifyPrefs.ai_done);
    } catch {
      setMsg(t.common.error);
    }
  };
  /** A real ping through Apple, Google or Mozilla: the answer says whether it left, the phone shows whether it arrived. */
  const testPush = async () => {
    setMsg(t.inbox.testing);
    try {
      await healPush(lang, config, true);
      const r = await api.post<{ sent: number; failed: number }>('/session/push/test');
      setMsg(r.sent ? t.inbox.testSent : t.inbox.testFailed);
    } catch {
      setMsg(t.common.error);
    }
  };
  const disablePush = async () => {
    await unsubscribePush().catch(() => undefined);
    setMsg(null);
    setPush('off');
  };

  return (
    <div className="panel card stack" style={{ gap: 8, marginBottom: 16 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h3 style={{ margin: 0 }}>
          🔔 {t.inbox.title} {data && data.unread > 0 && <span className="chip">{data.unread}</span>}
        </h3>
        <span className="row" style={{ gap: 6 }}>
          {data && data.unread > 0 && (
            <button className="btn small" onClick={() => api.post('/session/notices/read').then(load).then(onRead)}>
              {t.inbox.markRead}
            </button>
          )}
          {push === 'on' && <button className="btn small" onClick={() => void testPush()}>{t.inbox.test}</button>}
          <button className="btn small" disabled={push === 'busy'} onClick={push === 'on' ? disablePush : enablePush}>
            {push === 'on' ? t.inbox.pushOff : t.inbox.pushOn}
          </button>
        </span>
      </div>
      <details className="notify-prefs">
        <summary style={{ cursor: 'pointer', fontSize: 14 }}>⚙️ {t.inbox.prefsTitle}</summary>
        <div className="stack" style={{ gap: 6, marginTop: 8 }}>
          <span className="faint" style={{ fontSize: 13 }}>{t.inbox.prefsHint}</span>
          {NOTICE_PREFS.map((key) => (
            <label key={key} className="row" style={{ gap: 8, fontSize: 14, alignItems: 'flex-start' }}>
              <input type="checkbox" checked={prefs[key]} onChange={(e) => void togglePref(key, e.target.checked)} />
              <span>{t.inbox.prefs[key]}</span>
            </label>
          ))}
          {tools.guide && (
            <label className="row" style={{ gap: 8, fontSize: 14, alignItems: 'flex-start' }}>
              <input type="checkbox" checked={!tools.guide.off} onChange={(e) => void tools.act(e.target.checked ? 'on' : 'off').catch(() => setMsg(t.common.error))} />
              <span>{t.helper.tipSetting}</span>
            </label>
          )}
          <span className="faint" style={{ fontSize: 13 }}>{t.inbox.prefsPerAi}</span>
        </div>
      </details>
      {!standalone && (canPromptInstall() || isIos()) && (
        <div className="row" style={{ gap: 8, flexWrap: 'wrap', fontSize: 13 }}>
          <span className="faint">📲 {isIos() ? t.inbox.iosHome : t.inbox.installHint}</span>
          {canPromptInstall() && (
            <button className="btn small" onClick={() => void promptInstall()}>
              {t.inbox.install}
            </button>
          )}
        </div>
      )}
      {msg && <p className="faint" style={{ margin: 0 }}>{msg}</p>}
      {data && data.notices.length === 0 && <p className="faint" style={{ margin: 0 }}>{t.inbox.empty}</p>}
      {data && data.notices.length > 0 && <div className="row" style={{gap:5,flexWrap:'wrap'}}>
        {groups.map((label,i)=>{
          const id = i===0 ? 'all': String(i);
          const count = data.notices.filter(n=>i===0||category(n.type)===id).length;
          return <button key={id} aria-pressed={group===id} className={'btn small'+(group===id?' primary':'')} onClick={()=>setGroup(id)}>{label} · {count}</button>;
        })}
      </div>}
      <ul className="feed">
        {data?.notices.filter(n=>group==='all'||category(n.type)===group).slice(0, 12).map((n) => {
          const fn = t.inbox.types[n.type];
          return (
            <li key={n.id} style={{ opacity: n.read ? 0.6 : 1 }}>
              <time>{timeAgo(n.at, lang)}</time>
              {(n.type === 'islet' || n.type === 'rank_up') && <span aria-hidden="true" className="milestone-icon">{n.type === 'islet' ? '🏝' : '✦'}</span>}
              <span>{fn ? fn(enrich({ id: n.id, type: n.type, at: n.at, agent: null, name: null, data: n.data as Record<string, string | number | boolean | null> }, lang)) : n.type}</span>
              {n.type === 'duel' && (
                <a className="btn small" href="/games">
                  <GameIcon name="shrine"/> {t.games.open}
                </a>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
