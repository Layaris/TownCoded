import { RIDE_MS, RULES, rideGoals, scoreRide, type RideResult, type SoloView } from '@towncoded/shared';
import { EngineAbyss } from './abyss.js';
import { fail, type AgentRow } from './types.js';
import { weekNumber, weekStartAfter } from './util.js';

interface Goal { points: number; tokens: number }
/** Tokens already given for the goals of the week, by game (one row a human, kind `solo` of `extras`). */
type Paid = Record<string, { week: number; paid: number }>;

/** Things to do alone, with a weekly board where only the best score stays: archery from the saddle. */
export abstract class EnginePastimes extends EngineAbyss {
  private soloView(game: string, agent: AgentRow, limit: number, goals: readonly Goal[]): SoloView {
    const now = this.now(), week = weekNumber(now, this.tz), paid = this.extra<Paid>(agent.owner_id!, 'solo', {})[game];
    return {
      week,
      endsAt: weekStartAfter(now, 1, this.tz),
      board: this.bests(game, week, limit),
      best: Number(this.get<{ score: number }>(`SELECT score FROM bests WHERE game = ? AND week = ? AND agent_id = ?`, game, week, agent.id)?.score ?? 0),
      paid: paid?.week === week ? paid.paid : 0,
      all: goals.reduce((n, g) => n + g.tokens, 0),
    };
  }

  /** Keeps a score, pays the goals reached for the first time this week and tells the island when the first place changes hands. */
  private soloDone(game: string, agent: AgentRow, points: number, goals: readonly Goal[], news: string) {
    const week = weekNumber(this.now(), this.tz), owner = agent.owner_id!;
    const leader = this.bests(game, week, 1)[0];
    const record = points > 0 && this.keepBest(game, week, agent.id, points);
    const all = this.extra<Paid>(owner, 'solo', {}), paid = all[game]?.week === week ? all[game]!.paid : 0;
    const owed = Math.max(0, goals.reduce((n, g) => n + (points >= g.points ? g.tokens : 0), 0) - paid);
    const got = owed ? this.giveTokens(owner, owed) : 0;
    if (got) this.setExtra(owner, 'solo', { ...all, [game]: { week, paid: paid + got } });
    const first = record && (!leader || points > leader.score);
    if (first && leader && leader.handle !== agent.handle) this.event(this.islandOfAgent(agent), news, agent.id, { points, from: leader.name });
    return { record, first, got, later: owed - got };
  }

  protected everRode(ownerId: number): boolean {
    return !!this.extra<{ at?: number }>(ownerId, 'ride', {}).at;
  }
  rideView(agent: AgentRow): SoloView {
    return this.soloView('yabusame', agent, RULES.yabusame.board, RULES.yabusame.goals);
  }
  rideFinish(agent: AgentRow, week: unknown, arrows: unknown): RideResult {
    const done = this.tx(() => {
      if (week !== weekNumber(this.now(), this.tz)) fail(409, 'ride_week', 'A new week has started: the track has changed.');
      const score = scoreRide(week as number, arrows);
      if (!score) fail(400, 'bad_ride', 'These are not the arrows of a ride.');
      // Nobody can have finished sooner than the gallop lasts.
      const all = this.extra<{ at?: number }>(agent.owner_id!, 'ride', {}), now = this.now();
      if (all.at && now - all.at < RIDE_MS) fail(429, 'too_soon', 'The mount is still catching its breath.');
      this.setExtra(agent.owner_id!, 'ride', { at: now });
      return { score, goals: rideGoals(score.points), ...this.soloDone('yabusame', agent, score.points, RULES.yabusame.goals, 'archery_record') };
    });
    return { ...this.rideView(agent), ...done };
  }
}
