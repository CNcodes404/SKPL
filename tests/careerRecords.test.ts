// Run with: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  calculateCareerRecords,
  countMatchAwards,
  countSeasonAwards,
  type CareerMatch,
  type StatLine,
} from '../src/utils/careerRecords'

const RED = 'red'
const BLUE = 'blue'

const line = (match_id: string, player_id: string, team_id: string, kills: number, deaths: number, flags: number): StatLine => ({
  match_id,
  player_id,
  team_id,
  kills,
  deaths,
  flags,
})

const match = (id: string, season_id: string | null, redScore: number, blueScore: number, match_type: CareerMatch['match_type'] = 'REGULAR_SEASON'): CareerMatch => ({
  id,
  season_id,
  match_type,
  team_a_id: RED,
  team_b_id: BLUE,
  team_a_score: redScore,
  team_b_score: blueScore,
})

test('match awards go to the leader across both teams, ties all credited', () => {
  const stats = [
    line('m1', 'ann', RED, 10, 5, 2),
    line('m1', 'bob', BLUE, 10, 2, 0),
    line('m1', 'cat', BLUE, 4, 4, 1),
  ]
  const awards = countMatchAwards(stats, new Set(['m1']))
  assert.equal(awards.get('ann')?.topFragger, 1)
  assert.equal(awards.get('bob')?.topFragger, 1)
  assert.equal(awards.get('ann')?.flagLeader, 1)
  assert.equal(awards.get('bob')?.bestKD, 1) // 10/2 = 5
  assert.equal(awards.get('ann')?.bestKD, 0)
  assert.equal(awards.get('cat'), undefined)
})

test('zero deaths makes K/D equal kills', () => {
  const stats = [line('m1', 'ann', RED, 3, 0, 0), line('m1', 'bob', BLUE, 8, 3, 0)]
  const awards = countMatchAwards(stats, new Set(['m1']))
  assert.equal(awards.get('ann')?.bestKD, 1) // 3 vs 2.67
  assert.equal(awards.get('bob')?.bestKD, 0)
})

test('nobody leads when the best is zero, and incomplete matches are skipped', () => {
  const stats = [line('m1', 'ann', RED, 5, 1, 0), line('m1', 'bob', BLUE, 2, 1, 0), line('m2', 'bob', BLUE, 9, 0, 3)]
  const awards = countMatchAwards(stats, new Set(['m1']))
  assert.equal(awards.get('ann')?.flagLeader, 0)
  assert.equal(awards.get('ann')?.topFragger, 1)
  assert.equal(awards.get('bob'), undefined) // m2 isn't completed
})

test('season awards use season totals and only completed seasons', () => {
  const stats = [
    line('m1', 'ann', RED, 10, 5, 0),
    line('m2', 'ann', RED, 1, 5, 0),
    line('m1', 'bob', BLUE, 6, 1, 1),
    line('m2', 'bob', BLUE, 6, 1, 0),
    line('m3', 'cat', RED, 50, 1, 9),
  ]
  const seasonOf = new Map<string, string | null>([['m1', 's1'], ['m2', 's1'], ['m3', 's2']])
  const awards = countSeasonAwards(stats, seasonOf, new Set(['s1']))
  assert.equal(awards.get('bob')?.topFragger, 1) // 12 vs 11
  assert.equal(awards.get('bob')?.flagLeader, 1)
  assert.equal(awards.get('bob')?.bestKD, 1)
  assert.equal(awards.get('cat'), undefined)
})

test('career records: wins, finals, seasons and captaincy', () => {
  const matches = [
    match('m1', 's1', 3, 1),
    match('m2', 's1', 0, 2),
    match('m3', 's1', 4, 2, 'FINAL'),
    match('m4', 's2', 1, 3),
  ]
  const stats = [
    line('m1', 'ann', RED, 5, 1, 1),
    line('m3', 'ann', RED, 5, 1, 1),
    line('m4', 'ann', RED, 5, 1, 1),
    line('m1', 'bob', BLUE, 2, 2, 0),
  ]
  const records = calculateCareerRecords({
    matches,
    stats,
    completedSeasonIds: new Set(['s1']),
    // Ann captains Red in s1 (and skipped m2 — it still counts for her as captain).
    captains: [{ season_id: 's1', team_id: RED, player_id: 'ann' }],
    championTeamBySeason: new Map([['s1', RED]]),
  })
  const ann = records.get('ann')!
  assert.equal(ann.matchesPlayed, 3)
  assert.equal(ann.wins, 2)
  assert.equal(ann.finalsPlayed, 1)
  assert.equal(ann.seasonsPlayed, 2)
  assert.equal(ann.captainMatches, 3)
  assert.equal(ann.captainWins, 2)
  assert.equal(ann.captainTrophies, 1)
  assert.equal(records.get('bob')!.wins, 0)
})
