import { useState } from 'react';
import { THREADS, type Stitch, type AgentView } from '@towncoded/shared';
import { AvatarStage } from '../three/AvatarStage';
import { api } from '../api';
import { useLang } from '../i18n';

const start: Stitch = { motif: 'diamond', placement: 'hem', color: 0, curtain: false };
export default function Sashiko({ agent, initial, onChange }: { agent: AgentView; initial?: Stitch; onChange: () => void }) {
  const it = useLang().lang === 'it';
  const [value, set] = useState(initial ?? start);
  const [busy, wait] = useState(false);
  const [message, say] = useState('');
  const [removed, remove] = useState(false);
  function change(patch: Partial<Stitch>) {
    set({ ...value, ...patch });
    remove(false);
    say('');
  }
  async function save(pattern: Stitch | null) {
    wait(true);
    try {
      await api.post('/session/act', { action: 'studio', handle: agent.handle, step: 'stitch', value: pattern });
      remove(!pattern);
      say(it ? 'Fatto!' : 'Done!');
      onChange();
    } catch {
      say(it ? 'Salvataggio non riuscito. Riprova.' : 'Could not save. Try again.');
    } finally {
      wait(false);
    }
  }
  return (
    <fieldset className="stack" disabled={busy} style={{ border: 0, margin: 0 }}>
      <div style={{ height: 245, background: 'radial-gradient(ellipse,#fcdfb5,#869b98)', borderRadius: 12 }}>
        <AvatarStage tailor look={agent.look} outfit="haori" stitch={removed ? undefined : value} level={agent.level} />
      </div>
      <small>
        {it
          ? 'Anteprima gratuita. Il ricamo appare sugli haori indossati dagli spiriti della casa.'
          : 'Free preview. The pattern appears on haori worn by spirits in this home.'}
      </small>
      <div className="atelier-row">
        {(['rice', 'wave', 'diamond'] as const).map((motif, i) => (
          <button className="btn small" key={motif} aria-pressed={motif === value.motif} onClick={() => change({ motif })}>
            {(it ? ['Riso', 'Onde', 'Rombi'] : ['Rice', 'Waves', 'Diamonds'])[i]}
          </button>
        ))}
      </div>
      <div className="atelier-row">
        {THREADS.map((color, i) => (
          <button
            key={color}
            aria-label={
              (it ? ['Miele', 'Corallo', 'Menta', 'Lilla', 'Neve', 'Indaco'] : ['Honey', 'Coral', 'Mint', 'Lilac', 'Snow', 'Indigo'])[i]
            }
            aria-pressed={value.color === i}
            onClick={() => change({ color: i })}
            style={{
              cursor: 'pointer',
              background: color,
              color: i === 5 ? 'white' : '#15374a',
              border: '1px solid #75553766',
              borderRadius: '50%',
              width: 35,
              height: 35,
            }}
          >
            {value.color === i ? '✓' : ''}
          </button>
        ))}
      </div>
      <div className="atelier-row">
        {(['hem', 'obi', 'sleeve'] as const).map((placement, i) => (
          <button className="btn small" key={placement} aria-pressed={placement === value.placement} onClick={() => change({ placement })}>
            {(it ? ['Orlo', 'Cintura', 'Manica'] : ['Hem', 'Belt', 'Sleeve'])[i]}
          </button>
        ))}
      </div>
      {value.placement === 'sleeve' && (
        <label>
          <input type="checkbox" checked={!!value.pair} onChange={(e) => change({ pair: e.target.checked })} />{' '}
          {it ? 'Ricama entrambe le maniche' : 'Embroider both sleeves'}
        </label>
      )}
      <label>
        <input type="checkbox" checked={value.curtain} onChange={(e) => change({ curtain: e.target.checked })} />{' '}
        {it ? 'Abbina la tenda della casa' : 'Match the doorway curtain'}
      </label>
      <div className="atelier-row">
        <button
          className="btn small primary"
          disabled={!removed && JSON.stringify(value) === JSON.stringify(initial)}
          onClick={() => save(value)}
        >
          {it ? 'Salva ricamo' : 'Save embroidery'}
        </button>
        {initial && (
          <button className="btn small" onClick={() => save(null)}>
            {it ? 'Rimuovi' : 'Remove'}
          </button>
        )}
        <span role="status">{message}</span>
      </div>
    </fieldset>
  );
}
