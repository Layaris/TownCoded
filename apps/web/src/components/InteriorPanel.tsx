import { lazy, Suspense, useEffect, useState } from 'react';
import { ITEM_BY_ID, type AgentView } from '@towncoded/shared';
import { api, ApiError, type Interior } from '../api';
import { useLang } from '../i18n';

const InteriorStage = lazy(() => import('../three/InteriorStage').then((m) => ({ default: m.InteriorStage })));

interface TradeItem {
  id: number;
  item: string;
  spot: number | null;
}

/** The home seen from inside. Owners (editable) choose what goes in each slot; visitors just look. */
export function InteriorPanel({ handle, editable = false, agent = null, walk = false }: { handle: string; editable?: boolean; agent?: AgentView | null; walk?: boolean }) {
  const { t, lang } = useLang();
  const h = t.interior;
  const [data, setData] = useState<Interior | null>(null);
  const [owned, setOwned] = useState<TradeItem[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const load = () => {
    api.get<Interior>(`/interior/${handle}`).then(setData).catch(() => setData(null));
    if (editable)
      api
        .get<{ items: TradeItem[] }>(`/session/trade/${handle}`)
        .then((r) => setOwned((r.items ?? []).filter((i) => ['decor', 'pet'].includes(ITEM_BY_ID.get(i.item)?.slot ?? ''))))
        .catch(() => setOwned([]));
  };
  useEffect(load, [handle, editable]);

  const put = async (inventoryId: number, slot: number | null) => {
    setMsg(null);
    try {
      await api.post('/session/act', { handle, action: 'inside', inventory_id: inventoryId, slot });
      load();
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : t.common.error);
    }
  };

  if (!data) return null;
  const inside = new Map(data.items.map((i) => [i.slot, i]));
  const insideIds = new Set(data.items.map((i) => i.inventoryId));
  const free = owned.filter((o) => !insideIds.has(o.id));
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className={`interior-stage${walk ? ' walk' : ''}`}>
        <Suspense fallback={<p className="faint" style={{ margin: 0, padding: 16 }}>{t.common.loading}</p>}>
          <InteriorStage items={data.items} slots={data.slots} agent={agent} walk={walk} />
        </Suspense>
      </div>
      <p className="faint" style={{ margin: 0, fontSize: 12 }}>
        {h.slots(data.items.length, data.slots)}
        {walk ? ` · ${h.turn}` : ''}
      </p>
      {editable && (
        <div className="stack" style={{ gap: 6 }}>
          {Array.from({ length: data.slots }, (_, slot) => {
            const cur = inside.get(slot);
            return (
              <label key={slot} className="row" style={{ gap: 6 }}>
                <span className="dim" style={{ minWidth: 64, fontSize: 13 }}>{h.slot(slot + 1)}</span>
                <select
                  className="input"
                  style={{ flex: 1, minWidth: 0 }}
                  value={cur ? String(cur.inventoryId) : ''}
                  onChange={(e) => (e.target.value ? put(Number(e.target.value), slot) : cur && put(cur.inventoryId, null))}
                >
                  <option value="">{h.empty}</option>
                  {cur && <option value={cur.inventoryId}>{ITEM_BY_ID.get(cur.item)?.name[lang] ?? cur.item}</option>}
                  {free.map((o) => (
                    <option key={o.id} value={o.id}>
                      {ITEM_BY_ID.get(o.item)?.name[lang] ?? o.item}
                      {o.spot != null ? ` · ${h.fromGarden}` : ''}
                    </option>
                  ))}
                </select>
              </label>
            );
          })}
          {owned.length === 0 && <p className="faint" style={{ margin: 0, fontSize: 13 }}>{h.nothing}</p>}
        </div>
      )}
      {msg && <p className="dim" style={{ margin: 0 }}>{msg}</p>}
    </div>
  );
}
