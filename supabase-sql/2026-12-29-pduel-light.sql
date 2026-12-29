-- 【適用ずみ 2026-12-29】 クラス対戦を 軽くする：パーティを 端末から 直接 受け取る（sanmon_pduel_create2／join2）
--
-- ■ なぜ
--   前は へやを作る・入る たびに、その前に 端末が セーブ（数十万バイト）を 丸ごと 送り、サーバが それを ほどいて
--   レベルを 読んでいた。対戦を くりかえす 自習で、無料枠の 小さな CPU が いっぱいになった（2026-12-23）。
-- ■ しくみ
--   ・_pduel_party_from(p_party, p_size)：[{uid,defId,level}] から 前と 同じ形・同じ数を 作る
--     （匹数・uid の重なり・図鑑の表（sanmon_monster）に ある・レベル 1〜60。HP と 強さは サーバが 図鑑の表から 作る）
--   ・_pduel_party（セーブを読む 前の道）は 古い端末の ために 残し、中で _pduel_party_from を 呼ぶ
--   ・へやを作る・入るの 本体は _pduel_create／_pduel_join に まとめる。鍵・平日モード・番号ごとの停止・スタミナ・ロックの順は 前と 同じ
--   ・新しい sanmon_pduel_create2／join2（anon が 呼べる）。前の create／join も そのまま 使える
--   ※ レベルは 端末の 申告（前も 端末が 送った セーブから 読んでいたので、信頼の しかたは かわらない）
-- ■ 流しかた
--   この ファイル 全体を 1回（トランザクション。自己点検で ちがえば ぜんぶ 取り消し）。SANMON の 新しい版を 出す 前に 流す。
--   （流していなくても 新しい版は 前の道に 落ちる。戻すときは rollback/2026-12-29-pduel-light-rollback.sql）

begin;

-- 置きかえる 前の パーティ（セーブを 読める子。最大40人。3匹と 5匹）を 控える
create temp table _pduel_before (student_id uuid, size int, uids text[], res text) on commit drop;
do $do$
declare r record; n int; ids text[]; out text;
begin
  for r in select student_id, (data -> 'keys' ->> 'bm_adventure_v1')::jsonb as adv from public.sanmon_save
           where data -> 'keys' ? 'bm_adventure_v1' order by updated_at desc limit 40 loop
    foreach n in array array[3, 5] loop
      ids := array(select e ->> 'uid' from jsonb_array_elements(case when jsonb_typeof(r.adv -> 'owned') = 'array' then r.adv -> 'owned' else '[]'::jsonb end) with ordinality t(e, i) order by i limit n);
      continue when coalesce(array_length(ids, 1), 0) < n;
      begin out := public._pduel_party(r.student_id, ids, n)::text;
      exception when others then out := 'ERR ' || sqlerrm; end;
      insert into _pduel_before values (r.student_id, n, ids, out);
    end loop;
  end loop;
end $do$;

create or replace function public._pduel_party_from(p_party jsonb, p_size integer)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
-- p_party＝[{uid,defId,level}]（つれていく順）。検査と 数の作り方は 前の _pduel_party と 同じ
declare res jsonb := '[]'::jsonb; e jsonb; m public.sanmon_monster; lv int; hp int; atk int;
begin
  if p_size is null or p_size not in (3, 5) then raise exception 'パーティは 3匹か5匹だよ'; end if;
  if p_party is null or jsonb_typeof(p_party) <> 'array' then raise exception 'パーティの えらび方が 正しくありません'; end if;
  if jsonb_array_length(p_party) <> p_size
     or (select count(distinct x ->> 'uid') from jsonb_array_elements(p_party) x where length(x ->> 'uid') between 1 and 64) <> p_size then
    raise exception 'パーティの えらび方が 正しくありません';
  end if;
  for e in select value from jsonb_array_elements(p_party) loop
    select * into m from public.sanmon_monster where def_id = e ->> 'defId';
    if not found then raise exception 'その モンスターは たいせんに つれていけないよ'; end if;
    lv := least(60, greatest(1, coalesce((e ->> 'level')::int, 1)));
    hp := round(m.base_hp + m.base_hp * 0.12 * (lv - 1));
    atk := round(m.base_atk + m.base_atk * 0.10 * (lv - 1));
    res := res || jsonb_build_array(jsonb_build_object(
      'uid', e ->> 'uid', 'defId', m.def_id, 'level', lv, 'subtopic', m.subtopic, 'type', m.type,
      'maxHp', hp, 'hp', hp, 'power', round(sqrt(hp::numeric * atk), 4)));
  end loop;
  return res;
end $function$;

create or replace function public._pduel_party(p_student_id uuid, p_uids text[], p_size integer)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
-- 古い端末（sanmon_pduel_create／join）用：サーバの セーブ（keys.bm_adventure_v1）から [{uid,defId,level}] を 作って _pduel_party_from に わたす
declare adv jsonb; picks jsonb := '[]'::jsonb; u text; o jsonb;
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
    picks := picks || jsonb_build_array(jsonb_build_object('uid', u, 'defId', o -> 'defId', 'level', o -> 'level'));
  end loop;
  return public._pduel_party_from(picks, p_size);
end $function$;

create or replace function public._pduel_create(p_student_id uuid, p_uids text[], p_party jsonb, p_size integer)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
-- へやを作る（create と create2 の 共通。p_party が null なら セーブから、そうでなければ p_party から）。鍵・平日モード・番号の停止・ロックの順は 前と同じ
declare
  s public.students; d public.sanmon_duel; st int; old record; party jsonb;
  today date := (now() at time zone 'Asia/Tokyo')::date;
begin
  s := public._duel_student(p_student_id);
  perform public._duel_check_open(s.class_id); perform public._sanmon_check_student(p_student_id);
  party := case when p_party is null then public._pduel_party(p_student_id, p_uids, p_size)
                else public._pduel_party_from(p_party, p_size) end;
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

create or replace function public._pduel_join(p_student_id uuid, p_duel_id uuid, p_uids text[], p_party jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
-- へやに入る（join と join2 の 共通）。へやの行ロック → 2人の advisory lock の順は 前と同じ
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
  party := case when p_party is null then public._pduel_party(p_student_id, p_uids, d.party_size)
                else public._pduel_party_from(p_party, d.party_size) end;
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

create or replace function public.sanmon_pduel_create(p_student_id uuid, p_uids text[], p_size integer)
 returns jsonb
 language sql
 security definer
 set search_path to ''
as $function$
  select public._pduel_create(p_student_id, coalesce(p_uids, '{}'::text[]), null, p_size)
$function$;

create or replace function public.sanmon_pduel_join(p_student_id uuid, p_duel_id uuid, p_uids text[])
 returns jsonb
 language sql
 security definer
 set search_path to ''
as $function$
  select public._pduel_join(p_student_id, p_duel_id, coalesce(p_uids, '{}'::text[]), null)
$function$;

create or replace function public.sanmon_pduel_create2(p_student_id uuid, p_party jsonb, p_size integer)
 returns jsonb
 language sql
 security definer
 set search_path to ''
as $function$
  select public._pduel_create(p_student_id, null, coalesce(p_party, 'null'::jsonb), p_size)
$function$;

create or replace function public.sanmon_pduel_join2(p_student_id uuid, p_duel_id uuid, p_party jsonb)
 returns jsonb
 language sql
 security definer
 set search_path to ''
as $function$
  select public._pduel_join(p_student_id, p_duel_id, null, coalesce(p_party, 'null'::jsonb))
$function$;

revoke all on function public._pduel_party_from(jsonb, integer) from public, anon, authenticated;
revoke all on function public._pduel_party(uuid, text[], integer) from public, anon, authenticated;
revoke all on function public._pduel_create(uuid, text[], jsonb, integer) from public, anon, authenticated;
revoke all on function public._pduel_join(uuid, uuid, text[], jsonb) from public, anon, authenticated;
revoke all on function public.sanmon_pduel_create2(uuid, jsonb, integer) from public;
revoke all on function public.sanmon_pduel_join2(uuid, uuid, jsonb) from public;
grant execute on function public.sanmon_pduel_create2(uuid, jsonb, integer) to anon, authenticated, service_role;
grant execute on function public.sanmon_pduel_join2(uuid, uuid, jsonb) to anon, authenticated, service_role;

-- 自己点検（ちがえば raise で ぜんぶ 取り消し）
do $do$
declare r record; adv jsonb; picks jsonb; a text; b text; n int := 0;
begin
  for r in select * from _pduel_before loop
    begin a := public._pduel_party(r.student_id, r.uids, r.size)::text;
    exception when others then a := 'ERR ' || sqlerrm; end;
    if a is distinct from r.res then raise exception '点検：_pduel_party の 答えが かわった（% 匹）', r.size; end if;
    select (data -> 'keys' ->> 'bm_adventure_v1')::jsonb into adv from public.sanmon_save where student_id = r.student_id;
    select jsonb_agg(jsonb_build_object('uid', u, 'defId', o -> 'defId', 'level', o -> 'level') order by i) into picks
      from unnest(r.uids) with ordinality x(u, i),
           lateral (select e as o from jsonb_array_elements(adv -> 'owned') e where e ->> 'uid' = u limit 1) m;
    begin b := public._pduel_party_from(picks, r.size)::text;
    exception when others then b := 'ERR ' || sqlerrm; end;
    if b is distinct from r.res then raise exception '点検：_pduel_party_from が 前と ちがう（% 匹）', r.size; end if;
    n := n + 1;
  end loop;

  -- えらび方の まちがいは ことわる
  begin
    perform public._pduel_party_from('[{"uid":"a","defId":"x","level":1},{"uid":"a","defId":"x","level":1},{"uid":"b","defId":"x","level":1}]'::jsonb, 3);
    raise exception '点検：uid の 重なりを 通した';
  exception when others then if sqlerrm <> 'パーティの えらび方が 正しくありません' then raise; end if; end;

  if not has_function_privilege('anon', 'public.sanmon_pduel_create2(uuid, jsonb, integer)', 'execute')
     or not has_function_privilege('anon', 'public.sanmon_pduel_join2(uuid, uuid, jsonb)', 'execute')
     or not has_function_privilege('anon', 'public.sanmon_pduel_create(uuid, text[], integer)', 'execute')
     or not has_function_privilege('anon', 'public.sanmon_pduel_join(uuid, uuid, text[])', 'execute') then
    raise exception '点検：anon が 呼べない';
  end if;
  if has_function_privilege('anon', 'public._pduel_create(uuid, text[], jsonb, integer)', 'execute')
     or has_function_privilege('anon', 'public._pduel_join(uuid, uuid, text[], jsonb)', 'execute')
     or has_function_privilege('anon', 'public._pduel_party_from(jsonb, integer)', 'execute')
     or has_function_privilege('anon', 'public._pduel_party(uuid, text[], integer)', 'execute') then
    raise exception '点検：内部の 関数を anon が 呼べる';
  end if;
  raise notice '点検 OK：パーティ % 件が 前と 同じ', n;
end $do$;

commit;
notify pgrst, 'reload schema';
