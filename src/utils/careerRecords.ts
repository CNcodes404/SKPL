import type { Match, MatchPlayerStat } from '@/types'
import { calculateKD, determineMatchWinnerId } from './calculations'

export type StatLine = Pick<MatchPlayerStat, 'match_id' | 'player_id' | 'team_id' | 'kills' | 'deaths' | 'flags'>

/** How many times a player led in kills (Top Fragger), flags (Flag Leader) and K/D. */
export interface AwardCounts {
  topFragger: number
  flagLeader: number
  bestKD: number
}

interface Totals {
  player_id: string
  kills: number
  deaths: number
  flags: number
}

const emptyAwards = (): AwardCounts => ({ topFragger: 0, flagLeader: 0, bestKD: 0 })

export interface Leaders<T> {
  /** Everyone tied for the best value. */
  rows: T[]
  value: number
}

/** The rows tied for the best value, or null when the best is 0 (e.g. no one captured a flag). */
function leadersBy<T>(rows: T[], value: (r: T) => number): Leaders<T> | null {
  if (rows.length === 0) return null
  const best = Math.max(...rows.map(value))
  if (best <= 0) return null
  return { rows: rows.filter((r) => value(r) === best), value: best }
}

/** A match's (or season's) top killer, top flagger and best K/D; 0 deaths makes K/D equal kills. */
export function findLeaders<T extends { kills: number; deaths: number; flags: number }>(rows: T[]) {
  return {
    topKiller: leadersBy(rows, (r) => r.kills),
    topFlagger: leadersBy(rows, (r) => r.flags),
    bestKD: leadersBy(rows, (r) => calculateKD(r.kills, r.deaths)),
  }
}

function awardLeaders(groups: Iterable<Totals[]>): Map<string, AwardCounts> {
  const awards = new Map<string, AwardCounts>()
  const of = (playerId: string) => {
    let a = awards.get(playerId)
    if (!a) awards.set(playerId, (a = emptyAwards()))
    return a
  }
  for (const rows of groups) {
    const { topKiller, topFlagger, bestKD } = findLeaders(rows)
    for (const r of topKiller?.rows ?? []) of(r.player_id).topFragger++
    for (const r of topFlagger?.rows ?? []) of(r.player_id).flagLeader++
    for (const r of bestKD?.rows ?? []) of(r.player_id).bestKD++
  }
  return awards
}

function groupBy<T>(items: T[], key: (item: T) => string | null | undefined): Map<string, T[]> {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const k = key(item)
    if (k == null) continue
    const list = groups.get(k)
    if (list) list.push(item)
    else groups.set(k, [item])
  }
  return groups
}

/** Per player: how many completed matches they led, across both teams, in kills, flags and K/D. */
export function countMatchAwards(stats: StatLine[], completedMatchIds: Set<string>): Map<string, AwardCounts> {
  const byMatch = groupBy(
    stats.filter((s) => completedMatchIds.has(s.match_id)),
    (s) => s.match_id,
  )
  return awardLeaders(byMatch.values())
}

/** Per player: how many completed seasons they led in total kills, total flags and season K/D. */
export function countSeasonAwards(
  stats: StatLine[],
  seasonIdByMatch: Map<string, string | null>,
  completedSeasonIds: Set<string>,
): Map<string, AwardCounts> {
  const bySeason = groupBy(stats, (s) => {
    const seasonId = seasonIdByMatch.get(s.match_id)
    return seasonId && completedSeasonIds.has(seasonId) ? seasonId : null
  })
  const seasonTotals = [...bySeason.values()].map((rows) => {
    const totals = new Map<string, Totals>()
    for (const r of rows) {
      const t = totals.get(r.player_id) ?? { player_id: r.player_id, kills: 0, deaths: 0, flags: 0 }
      t.kills += r.kills
      t.deaths += r.deaths
      t.flags += r.flags
      totals.set(r.player_id, t)
    }
    return [...totals.values()]
  })
  return awardLeaders(seasonTotals)
}

export interface CareerRecord {
  matchesPlayed: number
  /** Matches played where the player's team won. */
  wins: number
  seasonsPlayed: number
  finalsPlayed: number
  matchAwards: AwardCounts
  seasonAwards: AwardCounts
  /** Every match their team played in the seasons they captained it. */
  captainMatches: number
  captainWins: number
  /** Titles won as the champion team's captain. */
  captainTrophies: number
}

export type CareerMatch = Pick<
  Match,
  'id' | 'season_id' | 'match_type' | 'team_a_id' | 'team_b_id' | 'team_a_score' | 'team_b_score'
>

/**
 * Career records for every player, from completed matches only (`matches`
 * must already be filtered to completed ones and to the exhibitions choice).
 */
export function calculateCareerRecords(input: {
  matches: CareerMatch[]
  stats: StatLine[]
  completedSeasonIds: Set<string>
  captains: { season_id: string; team_id: string; player_id: string }[]
  championTeamBySeason: Map<string, string>
}): Map<string, CareerRecord> {
  const { matches, completedSeasonIds, captains, championTeamBySeason } = input
  const matchById = new Map(matches.map((m) => [m.id, m]))
  const stats = input.stats.filter((s) => matchById.has(s.match_id))
  const winnerByMatch = new Map(matches.map((m) => [m.id, determineMatchWinnerId(m)]))

  const records = new Map<string, CareerRecord>()
  const of = (playerId: string) => {
    let r = records.get(playerId)
    if (!r) {
      r = {
        matchesPlayed: 0,
        wins: 0,
        seasonsPlayed: 0,
        finalsPlayed: 0,
        matchAwards: emptyAwards(),
        seasonAwards: emptyAwards(),
        captainMatches: 0,
        captainWins: 0,
        captainTrophies: 0,
      }
      records.set(playerId, r)
    }
    return r
  }

  const seasonsByPlayer = new Map<string, Set<string>>()
  for (const s of stats) {
    const m = matchById.get(s.match_id)!
    const r = of(s.player_id)
    r.matchesPlayed++
    if (winnerByMatch.get(m.id) === s.team_id) r.wins++
    if (m.match_type === 'FINAL') r.finalsPlayed++
    if (m.season_id) {
      const seasons = seasonsByPlayer.get(s.player_id) ?? new Set<string>()
      seasons.add(m.season_id)
      seasonsByPlayer.set(s.player_id, seasons)
    }
  }
  for (const [playerId, seasons] of seasonsByPlayer) of(playerId).seasonsPlayed = seasons.size

  for (const [playerId, awards] of countMatchAwards(stats, new Set(matchById.keys()))) of(playerId).matchAwards = awards
  const seasonIdByMatch = new Map(matches.map((m) => [m.id, m.season_id]))
  for (const [playerId, awards] of countSeasonAwards(stats, seasonIdByMatch, completedSeasonIds)) {
    of(playerId).seasonAwards = awards
  }

  const matchesBySeason = groupBy(matches, (m) => m.season_id)
  for (const c of captains) {
    const r = of(c.player_id)
    for (const m of matchesBySeason.get(c.season_id) ?? []) {
      if (m.team_a_id !== c.team_id && m.team_b_id !== c.team_id) continue
      r.captainMatches++
      if (winnerByMatch.get(m.id) === c.team_id) r.captainWins++
    }
    if (championTeamBySeason.get(c.season_id) === c.team_id) r.captainTrophies++
  }

  return records
}
