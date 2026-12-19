-- Rollback for migrations/0028_exhibition_game_mode.sql. Run in the SQL Editor.
--
-- Drops the exhibition game modes. Exhibitions themselves are kept.

drop function if exists create_exhibition_match(uuid, uuid, timestamptz, uuid[], uuid[], text);

create function create_exhibition_match(
  p_team_a_id uuid,
  p_team_b_id uuid,
  p_scheduled_at timestamptz,
  p_team_a_players uuid[],
  p_team_b_players uuid[]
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

  insert into matches (season_id, team_a_id, team_b_id, scheduled_at, match_type, status)
  values (null, p_team_a_id, p_team_b_id, p_scheduled_at, 'EXHIBITION', 'SCHEDULED')
  returning id into v_match_id;

  insert into match_player_stats (match_id, player_id, team_id, kills, deaths, flags)
  select v_match_id, p, p_team_a_id, 0, 0, 0 from unnest(p_team_a_players) as p
  union all
  select v_match_id, p, p_team_b_id, 0, 0, 0 from unnest(p_team_b_players) as p;

  return v_match_id;
end;
$$;

alter table tournaments drop column if exists exhibition_game_mode;
alter table matches drop constraint if exists exhibition_has_game_mode;
alter table matches drop column if exists game_mode;
