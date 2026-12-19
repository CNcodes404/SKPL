import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ALL_SEASONS } from '@/components/shared/SeasonSelector'

/**
 * Independent of the season selector — lets a viewer blend exhibition-match
 * stats into whatever season/all-time scope is already selected. Off by
 * default everywhere so exhibitions never change existing numbers unopted.
 */
export function ExhibitionsToggle({
  value,
  onChange,
}: {
  value: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <Tabs value={value ? 'WITH' : 'LEAGUE'} onValueChange={(v) => onChange(v === 'WITH')}>
      <TabsList>
        <TabsTrigger value="LEAGUE">League Only</TabsTrigger>
        <TabsTrigger value="WITH">Include Exhibitions</TabsTrigger>
      </TabsList>
    </Tabs>
  )
}

/**
 * Exhibitions belong to no season, so they only blend into All Seasons
 * views (a tournament's All Seasons takes the exhibitions of its game mode).
 * Says so when the toggle is on but a single season is selected.
 */
export function ExhibitionsScopeNote({ includeExhibitions, season }: { includeExhibitions: boolean; season: string }) {
  if (!includeExhibitions || !season || season === ALL_SEASONS) return null
  return (
    <p className="text-xs text-muted-foreground">
      Exhibition matches aren't part of any season, so single-season stats leave them out. Choose All Seasons to include them.
    </p>
  )
}
