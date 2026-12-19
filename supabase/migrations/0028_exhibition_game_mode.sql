-- Exhibition game modes: every exhibition match records which mode it was
-- played in (CTF, SOLO or KILLS), and every tournament says which mode's
-- exhibitions it takes. With "Include exhibitions" on, a tournament's
-- All Seasons stats then blend in the exhibitions of its mode. A single
-- season never includes exhibitions (they belong to no season).
--
--   matches.game_mode                  CTF / SOLO / KILLS, required for exhibitions,
--                                      null for every other match
--   tournaments.exhibition_game_mode   the mode a tournament takes (both current
--                                      tournaments: CTF); null = takes none
--
-- Every existing exhibition is marked CTF.
-- Replaced function: create_exhibition_match gains p_game_mode (default 'CTF',
-- so the old five-argument call keeps working).
-- Rollback: supabase/backups/0028_exhibition_game_mode_rollback.sql.

alter table matches
  add column game_mode text check (game_mode in ('CTF', 'SOLO', 'KILLS'));

update matches set game_mode = 'CTF' where match_type = 'EXHIBITION';

alter table matches
  add constraint exhibition_has_game_mode check (match_type <> 'EXHIBITION' or game_mode is not null);

alter table tournaments
  add column exhibition_game_mode text check (exhibition_game_mode in ('CTF', 'SOLO', 'KILLS'));

update tournaments set exhibition_game_mode = 'CTF' where slug in ('skctf', 'bluelock');

-- ─────────────────────────────────────────────────────────────────────────
-- create_exhibition_match, now with the game mode
-- ─────────────────────────────────────────────────────────────────────────

drop function create_exhibition_match(uuid, uuid, timestamptz, uuid[], uuid[]);

create function create_exhibition_match(
  p_team_a_id uuid,
  p_team_b_id uuid,
  p_scheduled_at timestamptz,
  p_team_a_players uuid[],
  p_team_b_players uuid[],
  p_game_mode text default 'CTF'
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match_id uuid;
begin
  if not is_admin() then
    raise exception 'Only administrators can create exhibition matches.';
  end if;

  insert into matches (season_id, team_a_id, team_b_id, scheduled_at, match_type, status, game_mode)
  values (null, p_team_a_id, p_team_b_id, p_scheduled_at, 'EXHIBITION', 'SCHEDULED', p_game_mode)
  returning id into v_match_id;

  insert into match_player_stats (match_id, player_id, team_id, kills, deaths, flags)
  select v_match_id, p, p_team_a_id, 0, 0, 0 from unnest(p_team_a_players) as p
  union all
  select v_match_id, p, p_team_b_id, 0, 0, 0 from unnest(p_team_b_players) as p;

  return v_match_id;
end;
$$;
