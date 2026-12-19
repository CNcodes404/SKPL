const PAGE_SIZE = 1000

/**
 * Runs a Supabase select page by page and returns every row. Supabase caps a
 * single response at 1000 rows, which match_player_stats outgrows. `build`
 * must return a fresh query each call; rows are paged in `id` order.
 */
export async function fetchAllRows<T>(build: () => any): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await build()
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1)
    if (error) throw error
    rows.push(...((data ?? []) as T[]))
    if (!data || data.length < PAGE_SIZE) return rows
  }
}
