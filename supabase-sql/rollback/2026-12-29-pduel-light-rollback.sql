-- 2026-12-29-pduel-light.sql を 戻す（パーティ・へやを作る・入るを 前の本文に もどし、create2／join2 を なくす）。
-- 戻しても 新しい版の SANMON は 前の道（セーブを 圧縮せずに 送ってから create／join）に 落ちる。
begin;

CREATE OR REPLACE FUNCTION public._pduel_party(p_student_id uuid, p_uids text[], p_size integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare adv jsonb; res jsonb := '[]'::jsonb; u text; o jsonb; m public.sanmon_monster; lv int; hp int; atk int;
begin
  if p_size is null or p_size not in (3, 5) then raise exception 'パーティは 3匹か5匹だよ'; end if;
  if p_uids is null or coalesce(array_length(p_uids, 1), 0) <> p_size
     or (select count(distinct x) from unnest(p_uids) x) <> p_size then
    raise exception 'パーティの えらび方が 正しくありません';
  end if;
  select (s.data -> 'keys' ->> 'bm_adventure_v1')::jsonb into adv from public.sanmon_save s where s.student_id = p_student_id;
  if adv is null then raise exception 'セーブが まだ サーバに とどいていないよ。すこし まって もういちど おしてね'; end if;
  foreach u in array p_uids loop
    o := (select e from jsonb_array_elements(adv -> 'owned') e where e ->> 'uid' = u limit 1);
    if o is null then raise exception 'セーブが まだ サーバに とどいていないよ。すこし まって もういちど おしてね'; end if;
    select * into m from public.sanmon_monster where def_id = o ->> 'defId';
    if not found then raise exception 'その モンスターは たいせんに つれていけないよ'; end if;
    lv := least(60, greatest(1, coalesce((o ->> 'level')::int, 1)));
    hp := round(m.base_hp + m.base_hp * 0.12 * (lv - 1));
    atk := round(m.base_atk + m.base_atk * 0.10 * (lv - 1));
    res := res || jsonb_build_array(jsonb_build_object(
      'uid', u, 'defId', m.def_id, 'level', lv, 'subtopic', m.subtopic, 'type', m.type,
      'maxHp', hp, 'hp', hp, 'power', round(sqrt(hp::numeric * atk), 4)));
  end loop;
  return res;
end $function$;

CREATE OR REPLACE FUNCTION public.sanmon_pduel_create(p_student_id uuid, p_uids text[], p_size integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  s public.students; d public.sanmon_duel; st int; old record; party jsonb;
  today date := (now() at time zone 'Asia/Tokyo')::date;
begin
  s := public._duel_student(p_student_id);
  perform public._duel_check_open(s.class_id); perform public._sanmon_check_student(p_student_id);
  party := public._pduel_party(p_student_id, p_uids, p_size);
  if public._duel_cost() > 0 then select stamina into st from public._sanmon_stamina(p_student_id); else st := 0; end if;
  if st < public._duel_cost() then
    raise exception 'スタミナが たりないよ（いま %・たいせんには %）', st, public._duel_cost();
  end if;
  for old in select id, host_id, status from public.sanmon_duel
             where (host_id = p_student_id or guest_id = p_student_id) and status <> 'finished' for update loop
    update public.sanmon_duel set status = 'finished', finished_at = now(),
      end_reason = case when old.status = 'waiting' then 'cancel' else 'left' end,
      winner = case when old.status = 'waiting' then null when old.host_id = p_student_id then 'guest' else 'host' end
    where id = old.id;
  end loop;
  insert into public.sanmon_duel (class_id, school_year, format, host_id, host_monsters, host_subtopics, party_size, host_party)
  values (s.class_id, public._school_year(today), 'party_' || p_size, p_student_id,
    array(select e ->> 'defId' from jsonb_array_elements(party) e),
    array(select e ->> 'subtopic' from jsonb_array_elements(party) e),
    p_size, party)
  returning * into d;
  return public._duel_view(d, p_student_id);
end $function$;

CREATE OR REPLACE FUNCTION public.sanmon_pduel_join(p_student_id uuid, p_duel_id uuid, p_uids text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  s public.students; d public.sanmon_duel; st_h int; st_g int; old record; party jsonb;
  now_tokyo timestamp := now() at time zone 'Asia/Tokyo';
begin
  s := public._duel_student(p_student_id);
  perform public._duel_check_open(s.class_id); perform public._sanmon_check_student(p_student_id);
  select * into d from public.sanmon_duel where id = p_duel_id for update;
  if not found or d.status <> 'waiting' or d.host_seen < now() - interval '30 seconds' then
    raise exception 'この へやは もう しまっているよ';
  end if;
  if d.party_size is null then raise exception 'この へやは 前の形の たいせんだよ。べつの へやに 入ってね'; end if;
  if d.class_id <> s.class_id then raise exception 'ちがう学級の へやには 入れないよ'; end if;
  if d.host_id = p_student_id then raise exception '自分の へやには 入れないよ'; end if;
  party := public._pduel_party(p_student_id, p_uids, d.party_size);
  perform pg_advisory_xact_lock(hashtext(least(d.host_id, p_student_id)::text));
  perform pg_advisory_xact_lock(hashtext(greatest(d.host_id, p_student_id)::text));
  if public._duel_cost() > 0 then select stamina into st_g from public._sanmon_stamina(p_student_id); else st_g := 0; end if;
  if st_g < public._duel_cost() then
    raise exception 'スタミナが たりないよ（いま %・たいせんには %）', st_g, public._duel_cost();
  end if;
  if public._duel_cost() > 0 then select stamina into st_h from public._sanmon_stamina(d.host_id); else st_h := 0; end if;
  if st_h < public._duel_cost() then
    update public.sanmon_duel set status = 'finished', finished_at = now(), end_reason = 'cancel' where id = d.id;
    raise exception 'へやを 作った子の スタミナが たりなくなったよ';
  end if;
  for old in select id, host_id, status from public.sanmon_duel
             where (host_id = p_student_id or guest_id = p_student_id) and status <> 'finished' and id <> d.id for update loop
    update public.sanmon_duel set status = 'finished', finished_at = now(),
      end_reason = case when old.status = 'waiting' then 'cancel' else 'left' end,
      winner = case when old.status = 'waiting' then null when old.host_id = p_student_id then 'guest' else 'host' end
    where id = old.id;
  end loop;
  if public._duel_cost() > 0 then insert into public.sanmon_spend (student_id, event_id, amount, reason, ts, spend_date, school_year)
  values
    (d.host_id, 'duel-' || d.id || '-h', public._duel_cost(), 'クラス対戦', (extract(epoch from now()) * 1000)::bigint, now_tokyo::date, public._school_year(now_tokyo::date)),
    (p_student_id, 'duel-' || d.id || '-g', public._duel_cost(), 'クラス対戦', (extract(epoch from now()) * 1000)::bigint, now_tokyo::date, public._school_year(now_tokyo::date))
  on conflict do nothing; end if;
  update public.sanmon_duel set status = 'playing', guest_id = p_student_id, guest_party = party,
    guest_monsters = array(select e ->> 'defId' from jsonb_array_elements(party) e),
    guest_subtopics = array(select e ->> 'subtopic' from jsonb_array_elements(party) e),
    guest_seen = now(), round = 1, round_subtopic = d.host_party -> 0 ->> 'subtopic',
    round_start = now() + interval '3 seconds',
    round_deadline = now() + interval '3 seconds' + make_interval(secs => public._pduel_cap_seconds())
  where id = d.id returning * into d;
  return public._duel_view(d, p_student_id);
end $function$;

revoke all on function public._pduel_party(uuid, text[], integer) from public, anon, authenticated;
drop function if exists public.sanmon_pduel_create2(uuid, jsonb, integer);
drop function if exists public.sanmon_pduel_join2(uuid, uuid, jsonb);
drop function if exists public._pduel_create(uuid, text[], jsonb, integer);
drop function if exists public._pduel_join(uuid, uuid, text[], jsonb);
drop function if exists public._pduel_party_from(jsonb, integer);

do $do$
begin
  if to_regprocedure('public.sanmon_pduel_create2(uuid, jsonb, integer)') is not null
     or not has_function_privilege('anon', 'public.sanmon_pduel_create(uuid, text[], integer)', 'execute')
     or not has_function_privilege('anon', 'public.sanmon_pduel_join(uuid, uuid, text[])', 'execute') then
    raise exception '戻せていない';
  end if;
  raise notice '戻した';
end $do$;

commit;
notify pgrst, 'reload schema';
