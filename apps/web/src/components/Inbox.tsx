import { GameIcon } from './GameIcon';
import { useEffect, useState } from 'react';
import { api, type ClientConfig, type Notice } from '../api';
import { timeAgo, useLang } from '../i18n';
import { enrich } from './feed';
import type { GuideTools } from './Guide';
import { NOTICE_DEFAULTS, NOTICE_PREFS, type NoticePref } from '@towncoded/shared';
import { canPromptInstall, isIos, isStandalone, onInstallChange, promptInstall, registerSw } from '../pwa';

/** The endpoint the server last accepted: a browser subscription alone (the server call failed) is not "on". */
const PUSH_OK_KEY = 'tc_push_registered';
function pushRegistered(endpoint: string): boolean {
  try {
    return localStorage.getItem(PUSH_OK_KEY) === endpoint;
  } catch {
    // No storage (private window): trust the subscription, as before.
    return true;
  }
}
function pushRegisteredUnknown(): boolean {
  try {
    return localStorage.getItem(PUSH_OK_KEY) == null;
  } catch {
    return false;
  }
}
function setPushRegistered(endpoint: string | null): void {
  try {
    localStorage.setItem(PUSH_OK_KEY, endpoint ?? '');
  } catch {
    // storage unavailable: the state is read again from the subscription next time
  }
}

function urlB64ToUint8(b64: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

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
    navigator.serviceWorker?.getRegistration().then(async (reg) => {
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (!sub) return;
      // Shown as on only once the server took it: otherwise "Enable" sends the same subscription again.
      if (pushRegistered(sub.endpoint)) return setPush('on');
      // Turned on before this check existed (nothing saved yet): confirm it with the server once.
      if (pushRegisteredUnknown())
        await api
          .post('/session/push', { endpoint: sub.endpoint })
          .then(() => {
            setPushRegistered(sub.endpoint);
            setPush('on');
          })
          .catch(() => setPushRegistered(''));
    });
  }, []);

  const enablePush = async () => {
    setMsg(null);
    if (iosNeedsHome) return setMsg(t.inbox.iosHome);
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return setMsg(t.inbox.pushUnsupported);
    if (!config?.vapidPublicKey) return setMsg(t.inbox.pushNotConfigured);
    setPush('busy');
    try {
      if ((await Notification.requestPermission()) !== 'granted') {
        setPush('off');
        return setMsg(t.inbox.pushDenied);
      }
      const reg = (await registerSw(lang)) ?? (await navigator.serviceWorker.register('/sw.js'));
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8(config.vapidPublicKey) });
      await api.post('/session/push', { endpoint: sub.endpoint });
      setPushRegistered(sub.endpoint);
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
  const disablePush = async () => {
    const reg = await navigator.serviceWorker?.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await api.post('/session/push/remove', { endpoint: sub.endpoint }).catch(() => undefined);
      await sub.unsubscribe();
    }
    setPushRegistered(null);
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
