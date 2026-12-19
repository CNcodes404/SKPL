import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { BackButton } from '@/components/shared/BackButton'
import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { SeasonSelector } from '@/components/shared/SeasonSelector'
import { TournamentSelector } from '@/components/shared/TournamentSelector'
import { ExhibitionsToggle, ExhibitionsScopeNote } from '@/components/shared/ExhibitionsToggle'
import { LoadingState } from '@/components/shared/LoadingState'
import { EmptyState } from '@/components/shared/EmptyState'
import { ErrorState } from '@/components/shared/ErrorState'
import { useSeasonFilter } from '@/hooks/useSeasonFilter'
import { useAsync } from '@/hooks/useAsync'
import { useUrlFlag } from '@/hooks/useUrlState'
import { getPlayerStatsForScope } from '@/services/stats'
import { PLAYER_STAT_LABELS, isPlayerStatType, playerStatValue, playerStatDisplay } from '@/utils/statTypes'

export default function StatsPlayerFull() {
  const { statType = '' } = useParams()
  const { seasons, selected, setSelected, tournaments, tournament, setTournament, tournamentScope } = useSeasonFilter(true, {
    startOnFirstTournament: true,
    syncUrl: true,
  })
  const [search, setSearch] = useState('')
  const [includeExhibitions, setIncludeExhibitions] = useUrlFlag('exhibitions')

  const { data: stats, loading, error } = useAsync(
    async () => {
      if (!selected) return []
      return getPlayerStatsForScope(selected, includeExhibitions, tournamentScope)
    },
    [selected, tournamentScope, includeExhibitions],
    { cache: 'stats:players-full' },
  )

  if (!isPlayerStatType(statType)) {
    return <ErrorState message="Unknown statistic." />
  }

  const filtered = (stats ?? [])
    .filter((s) => s.player.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => playerStatValue(b, statType) - playerStatValue(a, statType))

  return (
    <div className="flex flex-col gap-6">
      <div>
        <BackButton fallback="/stats" label="Back to Stats" />
        <h1 className="font-display text-3xl font-bold text-primary-900">{PLAYER_STAT_LABELS[statType]}</h1>
        <p className="text-sm text-muted-foreground">Full player ranking.</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <ExhibitionsToggle value={includeExhibitions} onChange={setIncludeExhibitions} />
        <TournamentSelector tournaments={tournaments} value={tournament} onChange={setTournament} />
        <SeasonSelector seasons={seasons} value={selected} onChange={setSelected} tournaments={tournaments} />
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search players…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
      </div>

      <ExhibitionsScopeNote includeExhibitions={includeExhibitions} season={selected} />

      {loading ? (
        <LoadingState rows={8} />
      ) : error ? (
        <ErrorState message="Unable to load statistics." />
      ) : filtered.length === 0 ? (
        <EmptyState title="No statistics available." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Rank</TableHead>
              <TableHead>Player</TableHead>
              <TableHead>Team</TableHead>
              <TableHead className="text-right">{PLAYER_STAT_LABELS[statType]}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((s, i) => (
              <TableRow key={s.player.id}>
                <TableCell className="font-display font-extrabold text-primary-800">{i + 1}</TableCell>
                <TableCell className="font-semibold text-primary-900">
                  <Link to={`/players/${s.player.id}`} className="hover:text-primary-700">
                    {s.player.name}
                  </Link>
                </TableCell>
                <TableCell className="text-muted-foreground">{s.team?.name ?? '—'}</TableCell>
                <TableCell className="text-right font-display font-bold text-primary-800">
                  {playerStatDisplay(s, statType)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  )
}
