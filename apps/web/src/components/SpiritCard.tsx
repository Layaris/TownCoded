import { ACHIEVEMENT_BY_ID, RANKS, type AgentView } from '@towncoded/shared';
import { useState } from 'react';
import { fmt, useLang } from '../i18n';

/**
 * Draws a shareable card (1080×1350 PNG) in the browser: the 3D avatar from the
 * profile canvas plus name, rank, Ki and badges. Nothing is uploaded anywhere.
 */
export function SpiritCardButton({ agent, badges, island, stage }: { agent: AgentView; badges: string[]; island: string | null; stage: () => HTMLCanvasElement | null }) {
  const { t, lang } = useLang();
  const [busy, setBusy] = useState(false);

  const make = async () => {
    setBusy(true);
    try {
      const W = 1080;
      const H = 1350;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d')!;
      const rank = RANKS[agent.level]!;
      const bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#2a2350');
      bg.addColorStop(1, '#14121f');
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(255,183,197,0.12)';
      for (let i = 0; i < 40; i++) g.fillRect((i * 263) % W, (i * 151) % 700, 14, 14);
      const src = stage();
      if (src) {
        const size = 760;
        g.drawImage(src, (W - size) / 2, 120, size, (size * src.height) / src.width);
      }
      g.textAlign = 'center';
      g.fillStyle = rank.color;
      g.font = '800 34px "M PLUS Rounded 1c", sans-serif';
      g.fillText(`${rank.letter} · ${rank.title}${agent.stars ? `  ★${agent.stars}` : ''}`, W / 2, 940);
      g.fillStyle = '#ffffff';
      g.font = '400 84px "Dela Gothic One", sans-serif';
      g.fillText(agent.name, W / 2, 1030);
      g.fillStyle = '#ffd166';
      g.font = '800 44px "M PLUS Rounded 1c", sans-serif';
      g.fillText(`${fmt(agent.ki, lang)} 気   ·   ${fmt(agent.tasks, lang)} ${t.agent.tasks}`, W / 2, 1100);
      g.font = '44px sans-serif';
      g.fillText(badges.slice(0, 12).map((b) => ACHIEVEMENT_BY_ID.get(b)?.icon ?? '').join(' '), W / 2, 1180);
      g.fillStyle = '#b9b0d6';
      g.font = '700 32px "M PLUS Rounded 1c", sans-serif';
      g.fillText(`${island ? `${island} · ` : ''}${location.host}/a/${agent.handle}`, W / 2, 1270);
      g.fillStyle = '#ff8fb1';
      g.font = '400 40px "Dela Gothic One", sans-serif';
      g.fillText('TownCoded', W / 2, 80);
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
      if (!blob) return;
      const file = new File([blob], `towncoded-${agent.handle}.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `${agent.name} · TownCoded` }).catch(() => undefined);
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <button className="btn small" onClick={make} disabled={busy}>
      🖼 {t.card.download}
    </button>
  );
}
