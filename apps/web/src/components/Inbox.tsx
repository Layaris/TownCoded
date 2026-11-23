import { useEffect, useState } from 'react';
import { api, type ClientConfig, type Notice } from '../api';
import { timeAgo, useLang } from '../i18n';
import { enrich } from './feed';

function urlB64ToUint8(b64: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** In-app notifications, plus optional browser push (opt-in, off by default). */
export function Inbox({ config }: { config: ClientConfig | null }) {
  const { t, lang } = useLang();
  const [data, setData] = useState<{ unread: number; notices: Notice[] } | null>(null);
  const [push, setPush] = useState<'off' | 'on' | 'busy'>('off');
  const [msg, setMsg] = useState<string | null>(null);
  const load = () => api.get<{ unread: number; notices: Notice[] }>('/session/notices').then(setData).catch(() => undefined);

  useEffect(() => {
    void load();
    navigator.serviceWorker?.getRegistration().then(async (reg) => {
      if (reg && (await reg.pushManager.getSubscription())) setPush('on');
    });
  }, []);

  const enablePush = async () => {
    setMsg(null);
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return setMsg(t.inbox.pushUnsupported);
    if (!config?.vapidPublicKey) return setMsg(t.inbox.pushNotConfigured);
    setPush('busy');
    try {
      if ((await Notification.requestPermission()) !== 'granted') {
        setPush('off');
        return setMsg(t.inbox.pushDenied);
      }
      const reg = await navigator.serviceWorker.register('/sw.js');
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8(config.vapidPublicKey) });
      await api.post('/session/push', { endpoint: sub.endpoint });
      setPush('on');
    } catch {
      setPush('off');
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
            <button className="btn small" onClick={() => api.post('/session/notices/read').then(load)}>
              {t.inbox.markRead}
            </button>
          )}
          <button className="btn small" disabled={push === 'busy'} onClick={push === 'on' ? disablePush : enablePush}>
            {push === 'on' ? t.inbox.pushOff : t.inbox.pushOn}
          </button>
        </span>
      </div>
      {msg && <p className="faint" style={{ margin: 0 }}>{msg}</p>}
      {data && data.notices.length === 0 && <p className="faint" style={{ margin: 0 }}>{t.inbox.empty}</p>}
      <ul className="feed">
        {data?.notices.slice(0, 12).map((n) => {
          const fn = t.inbox.types[n.type];
          return (
            <li key={n.id} style={{ opacity: n.read ? 0.6 : 1 }}>
              <time>{timeAgo(n.at, lang)}</time>
              <span>{fn ? fn(enrich({ id: n.id, type: n.type, at: n.at, agent: null, name: null, data: n.data as Record<string, string | number | boolean | null> }, lang)) : n.type}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
