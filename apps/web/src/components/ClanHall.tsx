import { GameIcon } from './GameIcon';
import { useEffect, useState } from 'react';
import { PRINTS, raidPhase, raidHelp, CLAN_BUILDING_ICON, CLAN_BUILDINGS, CLAN_COLORS, CLAN_EMBLEMS, EMBLEM_ICON, ITEM_BY_ID, MATERIALS, RULES, type ClanEmblem } from '@towncoded/shared';
import { api, ApiError, type ClanDetail, type ClanMine, type ClanMissionView, type ClanTourneyView, type SessionInfo } from '../api';
import { duration, fmt, useLang } from '../i18n';
import { ClanCourtyardSlot } from '../three/ClanCourtyardSlot';

/** A progress bar with its numbers. */
function Progress({ value, goal, label, done }: { value: number; goal: number; label: string; done?: boolean }) {
  return (
    <div className="stack" style={{ gap: 4 }}>
      <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
        <span>{label}</span>
        <span className="dim" style={{ whiteSpace: 'nowrap' }}>{done ? '✅' : `${Math.min(value, goal)}/${goal}`}</span>
      </div>
      <div className="bar">
        <span style={{ width: `${Math.min(100, (value / Math.max(1, goal)) * 100)}%` }} />
      </div>
    </div>
  );
}

/**
 * The clan hall on the clan page: level and what it unlocks, treasury and buildings, missions, the weekly board,
 * the monthly tournament, events, member perks; and, for members signed in, deposits, swaps, roles and settings.
 */
export function ClanHall({ clan, onChange }: { clan: ClanDetail; onChange: () => void }) {
  const { t, lang } = useLang();
  const h = t.clanHall;
  const [me, setMe] = useState<string | null>(null);
  const [mine, setMine] = useState<ClanMine | null>(null);
  const [tourney, setTourney] = useState<ClanTourneyView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState(10);
  const [swap, setSwap] = useState({ to: '', give: '', want: '', pieces: 1 });
  const [form, setForm] = useState({ name: clan.name, tag: clan.tag, color: clan.color, emblem: clan.emblem });

  const loadMine = async (handle: string) => {
    const m = await api.post<ClanMine>('/session/act', { handle, action: 'clanMine' });
    setMine(m);
  };
  useEffect(() => {
    api
      .get<SessionInfo & { signedIn?: false }>('/session')
      .then((s) => {
        const spirit = s.agents?.find((a) => !a.revoked && a.clan?.tag === clan.tag);
        if (spirit) {
          setMe(spirit.handle);
          void loadMine(spirit.handle).catch(() => undefined);
        }
      })
      .catch(() => undefined);
    api
      .get<ClanTourneyView>('/clans/tourney')
      .then(setTourney)
      .catch(() => setTourney(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clan.tag]);

  const [busy, setBusy] = useState(false);
  const act = async (body: Record<string, unknown>) => {
    if (!me || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.post<{ accepted?: boolean; reason?: string }>('/session/act', { handle: me, ...body });
      // A swap that could no longer happen is removed by the server with its reason: say it, the list reloads below.
      if (r && r.accepted === false && r.reason) setError(t.tradeErrors[r.reason] ?? r.reason);
      await loadMine(me);
      onChange();
    } catch (e) {
      setError(e instanceof ApiError ? t.tradeErrors[e.code] ?? e.message : t.common.error);
      void loadMine(me).catch(() => undefined);
      onChange();
    } finally {
      setBusy(false);
    }
  };
  const lead = async (body: Record<string, unknown>) => {
    if (!me) return;
    setError(null);
    try {
      const r = await api.post<{ tag?: string }>('/session/clan', { as: me, ...body });
      if (r.tag && r.tag !== clan.tag) location.href = `/clans/${r.tag}`;
      else onChange();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t.common.error);
    }
  };

  const role = mine?.role;
  const canBuild = role === 'leader' || role === 'treasurer';
  const matName = (k: string) => `${MATERIALS[k]?.icon ?? ''} ${MATERIALS[k]?.[lang] ?? k}`;
  const mission = (m: ClanMissionView) => (
    // Minutes show as hours.
    <Progress
      key={m.id}
      value={m.kind === 'minutes' ? Math.floor(m.value / 60) : m.value}
      goal={m.kind === 'minutes' ? m.goal / 60 : m.goal}
      label={`${m.icon} ${h.mission(m.kind, m.goal)}`}
      done={m.done}
    />
  );
  const ribbons = Object.entries(clan.ribbons).filter(([, n]) => n > 0);
  const ribbonIcon: Record<string, string> = { gold: '🥇', silver: '🥈', bronze: '🥉', cup: '🏆' };
  const rounds = tourney ? Math.max(0, ...tourney.matches.map((m) => m.round)) + 1 : 0;
  const firstRound = tourney?.matches.length ? Math.min(...tourney.matches.map((m) => m.round)) : 0;
  const roundsTotal = tourney?.matches.length ? Math.log2(tourney.matches.filter((m) => m.round === firstRound).length * 2) : 0;
  const members = clan.members.filter((m) => m.handle !== me);

  return (
    <div className="stack" style={{ gap: 16, marginBottom: 16 }}>
      {/* Level and treasury */}
      <div className="panel card stack" style={{ gap: 10 }}>
        <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <h3 style={{ margin: 0 }}>
            <GameIcon name="castle"/> {h.title} · {h.level(clan.level)}
          </h3>
          <span className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {clan.firstClan && <span className="chip"><GameIcon name="castle"/> {h.firstClan}</span>}
            {clan.working > 0 && <span className="chip"><GameIcon name="robot"/> {h.working(clan.working)}</span>}
            {ribbons.map(([k, n]) => (
              <span key={k} className="chip" title={h.ribbons}>
                {ribbonIcon[k] ?? '🎗️'} ×{n}
              </span>
            ))}
          </span>
        </div>
        <Progress
          value={clan.hours}
          goal={clan.nextLevelHours ?? clan.hours}
          label={`${h.hours(clan.hours)} · ${clan.nextLevelHours ? h.nextLevel(clan.nextLevelHours) : h.maxLevel}`}
        />
        <ol className="faint" style={{ margin: 0, paddingLeft: 20, fontSize: 14 }}>
          {h.unlocks.map((u, i) => (
            <li key={i} style={{ fontWeight: i + 1 === clan.level ? 700 : undefined, opacity: i + 1 <= clan.level ? 1 : 0.7 }}>
              {i + 1 <= clan.level ? '✓ ' : ''}
              {RULES.clanLevelHours[i]} h: {u}
              {RULES.clanLevelKi[i + 1] ? ` · ${h.levelPrize(RULES.clanLevelKi[i + 1]!)}` : ''}
            </li>
          ))}
        </ol>
        <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <b>
            <GameIcon name="coins"/> {h.treasury}: {fmt(clan.treasury, lang)} Ki
          </b>
          {mine?.clan && (
            <span className="row" style={{ gap: 6 }}>
              <input
                type="number"
                min={1}
                max={mine.depositLeft ?? RULES.clanDepositPerDay}
                value={amount}
                onChange={(e) => setAmount(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
                style={{ width: 80 }}
                aria-label={h.deposit}
              />
              <button className="btn small primary" disabled={!mine.depositLeft} onClick={() => act({ action: 'clanDeposit', amount })}>
                {h.deposit}
              </button>
            </span>
          )}
        </div>
        <p className="faint" style={{ margin: 0, fontSize: 13 }}>
          {mine?.clan ? `${h.depositLeft(mine.depositLeft ?? 0)} ` : ''}
          {h.treasuryNote}
        </p>
      </div>

      <ClanCourtyardSlot clan={clan} />
      {role === 'leader' && <label className="row"><GameIcon name="crest"/> {t.fair.flag}
        <select value={clan.print ?? 'waves'} disabled={busy} onChange={e => act({action:'clanPrint',value:e.target.value})}>
          {PRINTS.map(p => <option key={p} value={p}>{t.fair[p]}</option>)}
        </select>
      </label>}

      {/* Hall buildings */}
      <div className="panel card stack" style={{ gap: 8 }}>
        <h3 style={{ margin: 0 }}><GameIcon name="construction"/> {h.buildings}</h3>
        <p className="faint" style={{ margin: 0, fontSize: 13 }}>{clan.slots ? h.slots(clan.buildings.length, clan.slots) : h.noSlots}</p>
        {CLAN_BUILDINGS.map((b) => {
          const built = clan.buildings.includes(b);
          return (
            <div key={b} className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
              <span>
                {CLAN_BUILDING_ICON[b]} <b>{h.building[b]}</b> <span className="dim">· {h.buildingWhat[b]}</span>
              </span>
              {built ? (
                <span className="chip">✓</span>
              ) : (
                canBuild && (
                  <button
                    className="btn small"
                    disabled={clan.buildings.length >= clan.slots || clan.treasury < RULES.clanBuildingCost}
                    onClick={() => act({ action: 'clanBuild', building: b })}
                  >
                    {h.build} · {RULES.clanBuildingCost} Ki
                  </button>
                )
              )}
            </div>
          );
        })}
      </div>

      {/* Missions */}
      <div className="panel card stack" style={{ gap: 10 }}>
        <h3 style={{ margin: 0 }}><GameIcon name="rules"/> {h.missions}</h3>
        <b style={{ fontSize: 14 }}>{h.today}</b>
        {mission(clan.daily)}
        <p className="faint" style={{ margin: 0, fontSize: 13 }}>{h.dailyPrize}</p>
        <b style={{ fontSize: 14 }}>{h.week}</b>
        {clan.weekly ? (
          <>
            {clan.weekly.map(mission)}
            <p className="faint" style={{ margin: 0, fontSize: 13 }}>{h.weeklyPrize}</p>
            <p className="faint" style={{ margin: 0, fontSize: 13 }}><GameIcon name="diary"/> {h.chapters(clan.chapters)}</p>
          </>
        ) : (
          <p className="faint" style={{ margin: 0 }}>{h.weekLocked}</p>
        )}
      </div>

      {/* Weekly board and tournament */}
      <div className="panel card stack" style={{ gap: 8 }}>
        <h3 style={{ margin: 0 }}><GameIcon name="trophy"/> {h.board}</h3>
        <p style={{ margin: 0 }}>
          <b>{h.score(clan.board.score)}</b> · {h.active(clan.board.active)}
        </p>
        <p className="faint" style={{ margin: 0, fontSize: 13 }}>{h.boardNote}</p>
      </div>
      <div className="panel card stack" style={{ gap: 8 }}>
        <h3 style={{ margin: 0 }}><GameIcon name="trophy"/> {h.tourney}</h3>
        {!tourney || tourney.matches.length === 0 ? (
          <p className="faint" style={{ margin: 0 }}>{h.tourneyNone}</p>
        ) : (
          Array.from({ length: rounds }, (_, r) => r)
            .filter((r) => tourney.matches.some((m) => m.round === r))
            .map((r) => (
              <div key={r} className="stack" style={{ gap: 4 }}>
                <b style={{ fontSize: 14 }}>{h.roundName(r - firstRound, roundsTotal)}</b>
                {tourney.matches
                  .filter((m) => m.round === r)
                  .map((m, i) => (
                    <div key={i} className="row" style={{ justifyContent: 'space-between', gap: 8, fontWeight: m.a?.tag === clan.tag || m.b?.tag === clan.tag ? 700 : undefined }}>
                      <span>
                        {m.a ? `${EMBLEM_ICON[m.a.emblem as ClanEmblem] ?? '🎌'} [${m.a.tag}]` : '—'} {m.winner && m.winner === m.a?.tag ? '🏆' : ''}
                      </span>
                      <span className="dim">
                        {m.aScore} – {m.bScore}
                      </span>
                      <span>
                        {m.winner && m.winner === m.b?.tag ? '🏆' : ''} {m.b ? `[${m.b.tag}] ${EMBLEM_ICON[m.b.emblem as ClanEmblem] ?? '🎌'}` : '—'}
                      </span>
                    </div>
                  ))}
              </div>
            ))
        )}
        <p className="faint" style={{ margin: 0, fontSize: 13 }}>{h.tourneyNote}</p>
      </div>

      {/* Events */}
      <div className="panel card stack" style={{ gap: 8 }}>
        <h3 style={{ margin: 0 }}><GameIcon name="firework"/> {h.events}</h3>
        {clan.yokai.map((y, i) => (
          <Progress
            key={i}
            value={y.damage}
            goal={y.hp}
            done={y.defeated}
            label={`👹 ${h.yokai(y.kind)}${y.defeated ? ` · ${h.yokaiBeaten}` : ` · ${duration(y.endsAt - Date.now(), lang)}`}`}
          />
        ))}
        {clan.yokai.filter(y => y.kind === 'raid' && !y.defeated && y.endsAt > Date.now()).map(y => {
          const phase = raidPhase(y.damage,y.hp);
          const used = mine?.supplies?.includes(phase);
          const power = Math.min(raidHelp(phase), y.hp - y.damage - 1);
          return <div className="stack" key={y.id}>
            <strong>{t.fair.raid} · {t.fair[phase]}</strong>
            <small>{power > 0 ? t.fair.raidTip : t.fair.finish}</small>
            {mine?.clan && power > 0 && <button className="btn small" disabled={busy || used || !mine.rations}
              onClick={() => act({action:'raidSupply',id:y.id,phase})}>
              {used ? t.fair.supplied : !mine.rations ? t.tradeErrors.raid_food : `${t.fair.use} · +${power} ${t.fair.hp} (${mine.rations})`}
            </button>}
          </div>;
        })}
        {clan.merchant && (
          <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
            <span>
              <GameIcon name="market"/> {h.merchant(clan.merchant.price)}: <b>{ITEM_BY_ID.get(clan.merchant.item)?.name[lang] ?? clan.merchant.item}</b> ·{' '}
              {duration(clan.merchant.until - Date.now(), lang)}
            </span>
            {mine?.clan &&
              (mine.boughtMerchant ? (
                <span className="chip">{h.bought}</span>
              ) : (
                <button className="btn small primary" onClick={() => act({ action: 'clanMerchant' })}>
                  {h.buy}
                </button>
              ))}
          </div>
        )}
        <Progress value={Math.floor(clan.fireworks.minutes / 60)} goal={clan.fireworks.goal / 60} done={clan.fireworks.done} label={`🎆 ${h.fireworks(clan.fireworks.minutes, clan.fireworks.goal)}`} />
        {clan.fishCup.active && <p style={{ margin: 0 }}><GameIcon name="boost-fish"/> {h.fishCup(clan.fishCup.kg)}</p>}
        <ul className="faint" style={{ margin: 0, paddingLeft: 20, fontSize: 13 }}>
          {h.eventList.map((e, i) => (
            <li key={i}>{e}</li>
          ))}
        </ul>
      </div>

      {/* Perks */}
      <div className="panel card stack" style={{ gap: 6 }}>
        <h3 style={{ margin: 0 }}><GameIcon name="gift"/> {h.perks}</h3>
        <ul style={{ margin: 0, paddingLeft: 20 }}>
          {h.perkList.map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ul>
        {mine?.perksAt && <p className="faint" style={{ margin: 0, fontSize: 13 }}>{h.perksWait(new Date(mine.perksAt).toLocaleString(lang === 'it' ? 'it-IT' : 'en-US'))}</p>}
      </div>

      {/* Material swaps between members */}
      {mine?.clan && (
        <div className="panel card stack" style={{ gap: 8 }}>
          <h3 style={{ margin: 0 }}><GameIcon name="market"/> {h.swaps}</h3>
          {!mine.swapsIn?.length && !mine.swapsOut?.length && <p className="faint" style={{ margin: 0 }}>{h.noSwaps}</p>}
          {mine.swapsIn?.map((s) => (
            <div key={s.id} className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
              <span>{h.swapIn(s.other_name, s.pieces, matName(s.give), matName(s.want))}</span>
              <span className="row" style={{ gap: 6 }}>
                <button className="btn small primary" onClick={() => act({ action: 'clanSwapDecide', swap_id: s.id, accept: true })}>
                  {h.accept}
                </button>
                <button className="btn small" onClick={() => act({ action: 'clanSwapDecide', swap_id: s.id, accept: false })}>
                  {h.decline}
                </button>
              </span>
            </div>
          ))}
          {mine.swapsOut?.map((s) => (
            <div key={s.id} className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
              <span>{h.swapOut(s.other_name, s.pieces, matName(s.give), matName(s.want))}</span>
              <button className="btn small" onClick={() => act({ action: 'clanSwapCancel', swap_id: s.id })}>
                {h.cancel}
              </button>
            </div>
          ))}
          {members.length > 0 && (
            <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'end' }}>
              <label className="stack" style={{ gap: 2 }}>
                <span className="dim">{h.swapTo}</span>
                <select value={swap.to} onChange={(e) => setSwap({ ...swap, to: e.target.value })}>
                  <option value="">—</option>
                  {members.map((m) => (
                    <option key={m.handle} value={m.handle}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="stack" style={{ gap: 2 }}>
                <span className="dim">{h.give}</span>
                <select value={swap.give} onChange={(e) => setSwap({ ...swap, give: e.target.value })}>
                  <option value="">—</option>
                  {Object.entries(mine.materials ?? {})
                    .filter(([, n]) => n > 0)
                    .map(([k, n]) => (
                      <option key={k} value={k}>
                        {matName(k)} ({n})
                      </option>
                    ))}
                </select>
              </label>
              <label className="stack" style={{ gap: 2 }}>
                <span className="dim">{h.want}</span>
                <select value={swap.want} onChange={(e) => setSwap({ ...swap, want: e.target.value })}>
                  <option value="">—</option>
                  {Object.keys(MATERIALS).map((k) => (
                    <option key={k} value={k}>
                      {matName(k)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="stack" style={{ gap: 2 }}>
                <span className="dim">{h.pieces}</span>
                <input type="number" min={1} max={100} value={swap.pieces} style={{ width: 70 }} onChange={(e) => setSwap({ ...swap, pieces: Math.max(1, Math.floor(Number(e.target.value) || 1)) })} />
              </label>
              <button className="btn small primary" disabled={!swap.to || !swap.give || !swap.want} onClick={() => act({ action: 'clanSwap', ...swap })}>
                {h.swapOffer}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Leader: roles, name and banner */}
      {role === 'leader' && (
        <div className="panel card stack" style={{ gap: 8 }}>
          <h3 style={{ margin: 0 }}><GameIcon name="rank"/> {h.roles}</h3>
          {members.map((m) => {
            const r = m.handle === clan.vice ? 'vice' : m.handle === clan.treasurer ? 'treasurer' : null;
            return (
              <div key={m.handle} className="row" style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <span>
                  {m.name} {r && <span className="chip">{r === 'vice' ? h.vice : h.treasurer}</span>}
                </span>
                <span className="row" style={{ gap: 6 }}>
                  {r !== 'vice' && (
                    <button className="btn small" onClick={() => lead({ action: 'role', handle: m.handle, role: 'vice' })}>
                      {h.makeVice}
                    </button>
                  )}
                  {r !== 'treasurer' && (
                    <button className="btn small" onClick={() => lead({ action: 'role', handle: m.handle, role: 'treasurer' })}>
                      {h.makeTreasurer}
                    </button>
                  )}
                  {r && (
                    <button className="btn small" onClick={() => lead({ action: 'role', handle: m.handle, role: 'none' })}>
                      {h.removeRole}
                    </button>
                  )}
                </span>
              </div>
            );
          })}
          <h3 style={{ margin: '8px 0 0' }}><GameIcon name="crest"/> {h.settings}</h3>
          <p className="faint" style={{ margin: 0, fontSize: 13 }}>{h.renameNote(clan.renameFree)}</p>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'end' }}>
            <label className="stack" style={{ gap: 2 }}>
              <span className="dim">{h.name}</span>
              <input value={form.name} maxLength={24} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </label>
            <label className="stack" style={{ gap: 2 }}>
              <span className="dim">{h.tag}</span>
              <input value={form.tag} maxLength={4} style={{ width: 70 }} onChange={(e) => setForm({ ...form, tag: e.target.value.toUpperCase() })} />
            </label>
            <label className="stack" style={{ gap: 2 }}>
              <span className="dim">🎨</span>
              <select value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} style={{ background: form.color }}>
                {CLAN_COLORS.map((c) => (
                  <option key={c} value={c} style={{ background: c }}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="stack" style={{ gap: 2 }}>
              <span className="dim">{EMBLEM_ICON[form.emblem as ClanEmblem]}</span>
              <select value={form.emblem} onChange={(e) => setForm({ ...form, emblem: e.target.value })}>
                {CLAN_EMBLEMS.map((em) => (
                  <option key={em} value={em}>
                    {EMBLEM_ICON[em]} {em}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="btn small primary"
              onClick={() =>
                lead({
                  action: 'settings',
                  ...(form.name !== clan.name ? { name: form.name } : {}),
                  ...(form.tag !== clan.tag ? { tag: form.tag } : {}),
                  ...(form.color !== clan.color ? { color: form.color } : {}),
                  ...(form.emblem !== clan.emblem ? { emblem: form.emblem } : {}),
                })
              }
            >
              {h.save}
            </button>
          </div>
        </div>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
