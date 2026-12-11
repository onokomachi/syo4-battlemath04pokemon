-- 2026-12-11 いちど開いた町は 閉じない（先生と決めた：「いちど開いた町・祠は、あとで練習で まちがえても 閉じない」）
--
-- ■ なぜ
--   町が開くかどうかは 子どもの端末（kit の sanmonUnits）が、サーバの sanmon_status の数（練習7割・テスト3日・階段半分・ねばり3日）から決めている。
--   練習の「熟達」は 5問れんぞくノーミス（skill_state.perfect_streak >= 5）なので、まちがえると 0 に戻り、開いていた町が また 閉じていた。
--   サーバは町が開いているかを 計算していない（sanmon_spend も 見ない）ので、サーバに「いちど開いた」を覚えさせる。
--
-- ■ しくみ
--   1) 表 sanmon_town_open（student_id, town_key, opened_at）。RLS を入れて ポリシーなし＝直接は だれも読めない（sanmon_save などと同じ守り方）。
--   2) sanmon_town_open_mark(p_student_id, p_towns text[])：kit の fetchSanmonStatus が「メーターで開いているのに、サーバがまだ覚えていない町」だけを 1回の通信であずける。
--      足すだけ（ON CONFLICT DO NOTHING）。減らさない。町の key は SANMON の UNIT_KEYS（小文字・数字・_ -）。1回 20町まで。
--      ※ 開いたかどうかを 端末が申告する形（今も 町の開閉は端末の計算。信頼のしかたは かわらない）。サーバでメーターを再計算して確かめる版は 別（必要なら 後で）。
--   3) sanmon_status に opened_towns（町の key の配列）を足す。_sanmon_status_cached（PRISM）にも 足す。
--      既存の関数は 本文を書きかえず、名前を変えて残し、包む（pg_get_functiondef で 本番の定義が repo のファイルと ずれていても こわれない）。
--        sanmon_status             → _sanmon_status_pre_open      （もとの本文のまま）＋ 新しい sanmon_status（pre_open の結果 || opened_towns）
--        _sanmon_status_cached     → _sanmon_status_cached_pre_open ＋ 新しい _sanmon_status_cached（同じく）
--      ※ _sanmon_status_compute・refresh_sanmon_status_cache(_step)（キャッシュの作りなおし）は さわらない。キャッシュの中身は これまでどおり。
--   4) _export_tables()（「まるごと書き出す」）に sanmon_town_open を足す（DO ブロックで、本番の定義に1語 足すだけ）。
--
-- ■ 流しかた（先生が Supabase の SQL エディタで。順番どおりに 1ファイルを 1回。なんど流しても同じ＝冪等）
--   0) 先に 本番の定義を 確かめる（読むだけ）：
--        select pg_get_functiondef('public.sanmon_status(uuid)'::regprocedure);
--        select pg_get_functiondef('public._sanmon_status_cached(uuid)'::regprocedure);
--        select pg_get_functiondef('public._export_tables()'::regprocedure);
--      sanmon_status が「_sanmon_status_compute と _sanmon_pools を 呼ぶ形」（2026-11-19-sanmon-pools-fastpath.sql）なら OK。
--   1) このファイルを 流す。
--   2) 確かめる：
--        select public.sanmon_status('<student_id>') -> 'opened_towns';      -- [] が 返る（まだ 誰も あずけていない）
--        select public.sanmon_town_open_mark('<student_id>', array['rounding']);  -- ["rounding"]
--        select public.sanmon_status('<student_id>') -> 'opened_towns';      -- ["rounding"]
--        delete from public.sanmon_town_open where student_id = '<student_id>' and town_key = 'rounding';   -- 試しを 消す
--   3) kit（0.38.2〜）を上げた SANMON・SOL を本番に出す。SQL を先に流しておけば、kit が出たあと すぐ 動く。
--      SQL を まだ流していない間に 新しい kit が出ても、kit は エラーを無視して 今までどおり メーターだけで動く（端末のなかでは 開いたままになる）。
--
-- ■ もとに戻す（この変更だけを 取りけす。表は のこしても よい）
--     drop function if exists public.sanmon_town_open_mark(uuid, text[]);
--     -- 包みを はずして もとの名前に 戻す（pre_open があるときだけ）
--     do $$ begin
--       if exists (select 1 from pg_proc where proname = '_sanmon_status_pre_open' and pronamespace = 'public'::regnamespace) then
--         drop function public.sanmon_status(uuid);
--         alter function public._sanmon_status_pre_open(uuid) rename to sanmon_status;
--         grant execute on function public.sanmon_status(uuid) to anon, authenticated, service_role;
--       end if;
--       if exists (select 1 from pg_proc where proname = '_sanmon_status_cached_pre_open' and pronamespace = 'public'::regnamespace) then
--         drop function public._sanmon_status_cached(uuid);
--         alter function public._sanmon_status_cached_pre_open(uuid) rename to _sanmon_status_cached;
--         revoke all on function public._sanmon_status_cached(uuid) from public, anon;
--         grant execute on function public._sanmon_status_cached(uuid) to authenticated, service_role;
--       end if;
--     end $$;
--     drop function if exists public._sanmon_opened_towns(uuid);
--     -- 表を消すなら（覚えた「開いた町」が すべて 消える）： drop table public.sanmon_town_open;
--     -- _export_tables() から 'sanmon_town_open' を 外すなら 表を消す前に（書き出しの関数が 表が無くて エラーにならないよう）

-- 1) 表
create table if not exists public.sanmon_town_open (
  student_id uuid not null references public.students(id) on delete cascade,
  town_key   text not null check (town_key ~ '^[a-z0-9_-]{1,32}$'),
  opened_at  timestamptz not null default now(),
  primary key (student_id, town_key)
);
alter table public.sanmon_town_open enable row level security;
revoke all on table public.sanmon_town_open from anon, authenticated;

-- 2) 読む（その子の いちど開いた町。古い順）
create or replace function public._sanmon_opened_towns(p_student_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((select jsonb_agg(o.town_key order by o.opened_at, o.town_key)
                     from public.sanmon_town_open o where o.student_id = p_student_id), '[]'::jsonb);
$$;
revoke all on function public._sanmon_opened_towns(uuid) from public, anon, authenticated;

-- 3) あずける（足すだけ）。いま あずかっている町ぜんぶを 返す
create or replace function public.sanmon_town_open_mark(p_student_id uuid, p_towns text[])
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_student_id is null or not exists (select 1 from public.students where id = p_student_id) then
    raise exception '未登録の student_id です';
  end if;
  if p_towns is not null and array_length(p_towns, 1) > 0 then
    insert into public.sanmon_town_open (student_id, town_key)
    select p_student_id, t
    from (select distinct t from unnest(p_towns[1:20]) as t where t ~ '^[a-z0-9_-]{1,32}$') x
    on conflict (student_id, town_key) do nothing;
  end if;
  return public._sanmon_opened_towns(p_student_id);
end $$;
revoke all on function public.sanmon_town_open_mark(uuid, text[]) from public;
grant execute on function public.sanmon_town_open_mark(uuid, text[]) to anon, authenticated, service_role;

-- 4) sanmon_status に opened_towns（包む。もとの本文は _sanmon_status_pre_open のまま）
do $$ begin
  if not exists (select 1 from pg_proc where proname = '_sanmon_status_pre_open' and pronamespace = 'public'::regnamespace) then
    alter function public.sanmon_status(uuid) rename to _sanmon_status_pre_open;
  end if;
end $$;
revoke all on function public._sanmon_status_pre_open(uuid) from public, anon, authenticated;

create or replace function public.sanmon_status(p_student_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  return public._sanmon_status_pre_open(p_student_id)
      || jsonb_build_object('opened_towns', public._sanmon_opened_towns(p_student_id));
end $$;
revoke all on function public.sanmon_status(uuid) from public;
grant execute on function public.sanmon_status(uuid) to anon, authenticated, service_role;

-- 5) PRISM が読む _sanmon_status_cached にも opened_towns（PRISM の画面は class_sanmon_status → toStudent で opened に入れる。PRISM 側の仕事）
do $$ begin
  if not exists (select 1 from pg_proc where proname = '_sanmon_status_cached_pre_open' and pronamespace = 'public'::regnamespace) then
    alter function public._sanmon_status_cached(uuid) rename to _sanmon_status_cached_pre_open;
  end if;
end $$;
revoke all on function public._sanmon_status_cached_pre_open(uuid) from public, anon, authenticated;

create or replace function public._sanmon_status_cached(p_student_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select public._sanmon_status_cached_pre_open(p_student_id)
      || jsonb_build_object('opened_towns', public._sanmon_opened_towns(p_student_id));
$$;
revoke all on function public._sanmon_status_cached(uuid) from public, anon;
grant execute on function public._sanmon_status_cached(uuid) to authenticated, service_role;

-- 6) 「まるごと書き出す」に表を足す（本番の _export_tables() の定義に 1語 足す。すでに入っていれば なにもしない）
do $$
declare def text;
begin
  def := pg_get_functiondef('public._export_tables()'::regprocedure);
  if position('sanmon_town_open' in def) > 0 then
    raise notice '_export_tables() には すでに sanmon_town_open が入っています';
  elsif position('''catwars_save''' in def) > 0 then
    execute replace(def, '''catwars_save''', '''catwars_save'', ''sanmon_town_open''');
  elsif position('''jp_holiday''' in def) > 0 then
    execute replace(def, '''jp_holiday''', '''jp_holiday'', ''sanmon_town_open''');
  else
    raise warning '_export_tables() に sanmon_town_open を足せませんでした（catwars_save・jp_holiday が見つからない）。手で足してください';
  end if;
end $$;
revoke all on function public._export_tables() from public, anon, authenticated;
grant execute on function public._export_tables() to service_role;
