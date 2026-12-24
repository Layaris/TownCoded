import { lazy, Suspense, useEffect, useState } from 'react';
import { ITEM_BY_ID, type AgentView, type WorldSnapshot } from '@towncoded/shared';
import { api } from '../api';
import { useLang } from '../i18n';
import { useTheme } from '../theme';
import { Modal } from './Modal';
import { DECOR_SPOTS } from '../three/models';
import { useReducedMotion } from '../three/useReducedMotion';
import { Guard } from './Guard';
import './fitting.css';

const Avatar = lazy(() => import('../three/AvatarStage').then((m) => ({ default: m.AvatarStage })));
const Garden = lazy(() => import('../three/GardenPreview').then((m) => ({ default: m.GardenPreview })));

/** `list`: the items of the shelf it was opened from, to try one after the other. */
export function ShopPreview({ item, agent, close, list = [], onPick }: { item: string; agent: AgentView; close: () => void; list?: string[]; onPick?: (id: string) => void }) {
  const { t, lang } = useLang();
  const def = ITEM_BY_ID.get(item)!;
  const { theme } = useTheme();
  const effect = def.slot === 'aura' || def.slot === 'trail';
  const [night, setNight] = useState(theme === 'dark');
  const [compare, setCompare] = useState(false);
  const calm = useReducedMotion();
  const [walk, setWalk] = useState(!calm);
  const [jump, setJump] = useState(0);
  const at = list.indexOf(item);
  const step = (by: number) => onPick?.(list[(at + by + list.length) % list.length]!);
  const home = def.slot === 'home';
  const garden = home || def.slot === 'decor' || def.slot === 'pet';
  const [world, setWorld] = useState<WorldSnapshot | null>(null);
  const [failed, setFailed] = useState(false);
  const [spot, setSpot] = useState(0);
  useEffect(() => {
    let active = true;
    if (garden && agent.island != null)
      api
        .get<WorldSnapshot>(`/world?island=${agent.island}`)
        .then((w) => {
          if (!active) return;
          setWorld(w);
          const plot = w.plots.find((p) => p.ownerTag === agent.ownerTag);
          const empty = DECOR_SPOTS.findIndex((_, i) => !plot?.decor.some((d) => d.spot === i));
          setSpot(Math.max(0, empty));
        })
        .catch(() => {
          if (active) setFailed(true);
        });
    return () => {
      active = false;
    };
  }, [garden, agent.island, agent.ownerTag]);
  const plot = world?.plots.find((p) => p.ownerTag === agent.ownerTag);
  return (
    <Modal title={def.name[lang]} onClose={close}>
      <div className="fitting-bar">
        {list.length > 1 && onPick && (
          <span>
            <button className="btn small" aria-label={t.fitting.back} title={t.fitting.back} onClick={() => step(-1)}>‹</button>
            <small>{at + 1}/{list.length}</small>
            <button className="btn small" aria-label={t.fitting.next} title={t.fitting.next} onClick={() => step(1)}>›</button>
          </span>
        )}
        <button className="btn small" aria-pressed={compare} onClick={()=>setCompare(!compare)}>
          {compare ? def.name[lang] : t.vive.compare}
        </button>
        {!garden && (
          <span>
            <button className="btn small" aria-pressed={walk} onClick={() => setWalk(!walk)}>{walk ? t.fitting.stand : t.fitting.walk}</button>
            <button className="btn small primary" onClick={() => setJump(jump + 1)}>{t.walk.jump}</button>
          </span>
        )}
      </div>
      <Suspense fallback={<p>{t.common.loading}</p>}>
        <div className={effect ? 'effect-preview' : 'shop-preview-stage'} data-light={effect && night ? 'night' : 'day'}>
          {effect && (
            <div className="effect-light" role="group" aria-label={t.spend.previewLight}>
              <button className={`btn small${!night ? ' primary' : ''}`} type="button" aria-pressed={!night} onClick={() => setNight(false)}>
                {t.spend.previewDay}
              </button>
              <button className={`btn small${night ? ' primary' : ''}`} type="button" aria-pressed={night} onClick={() => setNight(true)}>
                {t.spend.previewNight}
              </button>
            </div>
          )}
          {!garden ? (
            <Avatar
              look={agent.look}
              level={agent.level}
              dye={agent.dye}
              outfit={compare ? agent.outfit : def.slot === 'outfit' ? item : agent.outfit}
              accessory={compare ? agent.accessory : def.slot === 'accessory' ? item : agent.accessory}
              head={compare ? agent.head : def.slot === 'head' ? item : agent.head}
              aura={compare ? agent.aura : def.slot === 'aura' ? item : effect ? null : agent.aura}
              trail={compare ? agent.trail : def.slot === 'trail' ? item : effect ? null : agent.trail}
              shoes={compare ? agent.shoes : def.slot === 'shoes' ? item : agent.shoes}
              charm={compare ? agent.charm : def.slot === 'charm' ? item : agent.charm}
              gadget={!compare && def.slot === 'gadget' ? item : null}
              mount={!compare && def.slot === 'mount' ? item : null}
              effectStudio={effect}
              night={effect && night}
              fitting={{ walk, jump }}
            />
          ) : world && plot ? (
            <Guard fallback={<p>{t.crash.part}</p>}>
              <Garden
                plot={home && !compare ? { ...plot, home: def.tier ?? Math.max(5,plot.home+1), build:null } : plot}
                item={home || compare ? null : item}
                spot={spot}
                season={world.season.theme}
                resident={{ name: agent.name, handle: agent.handle, working: false, atHome: true, workshop: agent.workshop }}
              />
            </Guard>
          ) : (
            <p>{failed ? t.common.error : world || agent.island == null ? t.life.noPlot : t.common.loading}</p>
          )}
        </div>
        {garden && !home && !compare && plot && (
          <label>
            {t.life.spot}{' '}
            <select value={spot} onChange={(e) => setSpot(Number(e.target.value))}>
              {DECOR_SPOTS.map((_, i) => (
                <option key={i} value={i}>
                  {i + 1}
                </option>
              ))}
            </select>
          </label>
        )}
      </Suspense>
    </Modal>
  );
}
