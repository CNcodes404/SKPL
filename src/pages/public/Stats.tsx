import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { SeasonSelector } from '@/components/shared/SeasonSelector'
import { TournamentSelector } from '@/components/shared/TournamentSelector'
import { ExhibitionsToggle, ExhibitionsScopeNote } from '@/components/shared/ExhibitionsToggle'
import { LeaderboardCard, type LeaderboardEntry } from '@/components/shared/LeaderboardCard'
import { LoadingGrid } from '@/components/shared/LoadingState'
import { ErrorState } from '@/components/shared/ErrorState'
import { EmptyState } from '@/components/shared/EmptyState'
import { useSeasonFilter } from '@/hooks/useSeasonFilter'
import { useAsync } from '@/hooks/useAsync'
import { useUrlFlag, useUrlState } from '@/hooks/useUrlState'
import { getPlayerStatsForScope, getTeamStatsForScope } from '@/services/stats'
import { getCareerRecords, getPlayerHonors, listPlayersWithCurrentTeam } from '@/services/players'
import { calculateWinRate } from '@/utils/calculations'
import {
  PLAYER_STAT_TYPES,
  PLAYER_STAT_LABELS,
  TEAM_STAT_TYPES,
  TEAM_STAT_LABELS,
  playerStatValue,
  playerStatDisplay,
  teamStatValue,
  teamStatDisplay,
} from '@/utils/statTypes'
import { BarChart3 } from 'lucide-react'

interface HonorBoard {
  title: string
  entries: LeaderboardEntry[]
}

export default function Stats() {
  const { seasons, selected, setSelected, tournaments, tournament, setTournament, tournamentScope } = useSeasonFilter(true, {
    startOnFirstTournament: true,
    syncUrl: true,
  })
  const [includeExhibitions, setIncludeExhibitions] = useUrlFlag('exhibitions')
  const [tab, setTab] = useUrlState<'player' | 'team'>('tab', 'player', ['player', 'team'])

  const { data: playerStats, loading: playersLoading, error: playersError } = useAsync(async () => {
    if (!selected) return []
    return getPlayerStatsForScope(selected, includeExhibitions, tournamentScope)
  }, [selected, includeExhibitions, tournamentScope], { cache: 'stats:players' })

  const { data: teamStats, loading: teamsLoading, error: teamsError } = useAsync(async () => {
    if (!selected) return []
    return getTeamStatsForScope(selected, includeExhibitions, tournamentScope)
  }, [selected, includeExhibitions, tournamentScope], { cache: 'stats:teams' })

  // Career honors are career-wide, not season-scoped — fetched independent of
  // the season selector above, but still respect the exhibitions toggle.
  const { data: honorGroups } = useAsync(async () => {
    const [honors, records, roster] = await Promise.all([
      getPlayerHonors(includeExhibitions),
      getCareerRecords(includeExhibitions),
      listPlayersWithCurrentTeam(true),
    ])
    const rows = roster.map((r) => ({
      player: r.player,
      teamName: r.currentTeam?.name,
      honors: honors[r.player.id],
      record: records.get(r.player.id),
    }))
    type Row = (typeof rows)[number]

    const countBoard = (title: string, count: (r: Row) => number | undefined): HonorBoard => ({
      title,
      entries: rows
        .map((r) => ({ r, n: count(r) ?? 0 }))
        .filter(({ n }) => n > 0)
        .sort((a, b) => b.n - a.n || a.r.player.name.localeCompare(b.r.player.name))
        .map(({ r, n }) => ({ id: r.player.id, name: r.player.name, teamName: r.teamName, value: String(n) })),
    })
    // Ties on percentage go to whoever did it over more matches.
    const winRateBoard = (title: string, wins: (r: Row) => number, played: (r: Row) => number): HonorBoard => ({
      title,
      entries: rows
        .filter((r) => played(r) > 0)
        .map((r) => ({ r, w: wins(r), m: played(r), pct: calculateWinRate(wins(r), played(r)) }))
        .sort((a, b) => b.pct - a.pct || b.m - a.m)
        .map(({ r, w, m, pct }) => ({
          id: r.player.id,
          name: r.player.name,
          teamName: r.teamName,
          value: `${pct}% (${w}/${m})`,
        })),
    })

    const groups: { title: string; boards: HonorBoard[] }[] = [
      {
        title: 'Awards',
        boards: [
          countBoard('Most Match MVPs', (r) => r.honors?.matchMvps),
          countBoard('Most Season MVPs', (r) => r.honors?.seasonMvps),
          countBoard('Most Times Top Killer', (r) => r.record?.matchAwards.topFragger),
          countBoard('Most Times Top Flagger', (r) => r.record?.matchAwards.flagLeader),
          countBoard('Most Times Best K/D', (r) => r.record?.matchAwards.bestKD),
          countBoard('Most Times Season Top Killer', (r) => r.record?.seasonAwards.topFragger),
          countBoard('Most Times Season Top Flagger', (r) => r.record?.seasonAwards.flagLeader),
          countBoard('Most Times Season Best K/D', (r) => r.record?.seasonAwards.bestKD),
        ],
      },
      {
        title: 'Career',
        boards: [
          countBoard('Most Matches Played', (r) => r.record?.matchesPlayed),
          countBoard('Most Wins', (r) => r.record?.wins),
          winRateBoard('Best Win Rate', (r) => r.record?.wins ?? 0, (r) => r.record?.matchesPlayed ?? 0),
          countBoard('Most Trophies (as Player)', (r) => r.honors?.goldTrophies),
          countBoard('Most Runner-up Finishes', (r) => r.honors?.silverTrophies),
          countBoard('Most Finals Played', (r) => r.record?.finalsPlayed),
          countBoard('Most Seasons Played', (r) => r.record?.seasonsPlayed),
        ],
      },
      {
        title: 'Captaincy',
        boards: [
          countBoard('Most Trophies as Captain', (r) => r.record?.captainTrophies),
          countBoard('Most Matches as Captain', (r) => r.record?.captainMatches),
          countBoard('Most Wins as Captain', (r) => r.record?.captainWins),
          winRateBoard('Best Win Rate as Captain', (r) => r.record?.captainWins ?? 0, (r) => r.record?.captainMatches ?? 0),
        ],
      },
    ]
    return groups
      .map((g) => ({ ...g, boards: g.boards.filter((b) => b.entries.length > 0) }))
      .filter((g) => g.boards.length > 0)
  }, [includeExhibitions], { cache: 'stats:career-honors' })

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold text-primary-900">Statistics</h1>
          <p className="text-sm text-muted-foreground">League leaders across every category.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <ExhibitionsToggle value={includeExhibitions} onChange={setIncludeExhibitions} />
          <TournamentSelector tournaments={tournaments} value={tournament} onChange={setTournament} />
          <SeasonSelector seasons={seasons} value={selected} onChange={setSelected} tournaments={tournaments} />
        </div>
      </div>

      <ExhibitionsScopeNote includeExhibitions={includeExhibitions} season={selected} />

      <Tabs value={tab} onValueChange={(v) => setTab(v as 'player' | 'team')}>
        <TabsList>
          <TabsTrigger value="player">Player</TabsTrigger>
          <TabsTrigger value="team">Team</TabsTrigger>
        </TabsList>

        <TabsContent value="player">
          {playersLoading ? (
            <LoadingGrid items={5} />
          ) : playersError ? (
            <ErrorState message="Unable to load player statistics." />
          ) : !playerStats || playerStats.length === 0 ? (
            <EmptyState title="No statistics available for this season." icon={BarChart3} />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {PLAYER_STAT_TYPES.map((type) => {
                const sorted = [...playerStats].sort((a, b) => playerStatValue(b, type) - playerStatValue(a, type))
                return (
                  <LeaderboardCard
                    key={type}
                    title={PLAYER_STAT_LABELS[type]}
                    entries={sorted.map((s) => ({
                      id: s.player.id,
                      name: s.player.name,
                      teamName: s.team?.name,
                      value: playerStatDisplay(s, type),
                    }))}
                    viewAllTo={`/stats/players/${type}?season=${selected}&tournament=${tournament}${includeExhibitions ? '&exhibitions=1' : ''}`}
                    entryHref={(entry) => `/players/${entry.id}`}
                  />
                )
              })}
            </div>
          )}

          {honorGroups && honorGroups.length > 0 ? (
            <div className="mt-6 flex flex-col gap-4">
              <h2 className="font-display text-xl font-bold text-primary-900">Career Honors</h2>
              {honorGroups.map((group) => (
                <div key={group.title} className="flex flex-col gap-3">
                  <h3 className="font-display text-sm font-bold uppercase tracking-wide text-muted-foreground">{group.title}</h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {group.boards.map((board) => (
                      <LeaderboardCard
                        key={board.title}
                        title={board.title}
                        entries={board.entries}
                        entryHref={(entry) => `/players/${entry.id}`}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </TabsContent>

        <TabsContent value="team">
          {teamsLoading ? (
            <LoadingGrid items={5} />
          ) : teamsError ? (
            <ErrorState message="Unable to load team statistics." />
          ) : !teamStats || teamStats.length === 0 ? (
            <EmptyState title="No statistics available for this season." icon={BarChart3} />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {TEAM_STAT_TYPES.map((type) => {
                const sorted = [...teamStats].sort((a, b) => teamStatValue(b, type) - teamStatValue(a, type))
                return (
                  <LeaderboardCard
                    key={type}
                    title={TEAM_STAT_LABELS[type]}
                    entries={sorted.map((s) => ({
                      id: s.team.id,
                      name: s.team.name,
                      value: teamStatDisplay(s, type),
                    }))}
                    viewAllTo={`/stats/teams/${type}?season=${selected}&tournament=${tournament}${includeExhibitions ? '&exhibitions=1' : ''}`}
                    entryHref={(entry) => `/teams/${entry.id}`}
                  />
                )
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
