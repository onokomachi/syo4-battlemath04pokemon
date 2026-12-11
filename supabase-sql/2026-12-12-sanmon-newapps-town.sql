-- 2026-12-12 大きい数・折れ線グラフ・角の 単元アプリ（ookiikazu・oresen・kakudo）を 町につなぐ（サーバ側）
--
-- ■ なぜ
--   この3つの町には これまで 単元アプリが無く、SANMON の れんしゅう・ふくしゅう だけで 町のスタミナがたまっていた。
--   単元アプリができた（2026-12-11。kit 0.40.0 で SANMON_UNITS に appId と alwaysOpen を付けた）ので、
--   (1) そのアプリの正解を この町のスタミナにする  (2) この町の練習の項目の表 sanmon_town_skill に入れる（バトル1回の数・祠の熟達の材料）。
--   町は これまでどおり はじめから開いている（alwaysOpen）。数字が下がるものは無い（スタミナ・かけら・バトル1回の数は 今までと同じか それ以上）。
--
-- ■ 何を変えるか
--   1) public._sanmon_pool(p_app, p_skill) に 3つの when を足す（ookiikazu→bignum・oresen→graph・kakudo→angle）。
--      **元にした定義**：supabase-sql/2026-11-09-sanmon-town-stamina.sql の 36〜45行目（_sanmon_pool はここにしか 定義が無い。ほかのファイルは 呼ぶだけ）。
--      その定義の when を そのまま写し、3行を 足しただけ。create or replace なので 権限（revoke all ... from public, anon, authenticated）は 変わらない。
--      足さないと、新しいアプリの正解が 町ではなく 共通スタミナ（null）に入る。
--   2) public.sanmon_town_skill に 3町ぶんの行を足す（kit のカタログから `node scripts/export-town-skills.mjs` で作った行のうち bignum・graph・angle だけ。
--      ほかの町の行は さわらない＝delete しない。on conflict do nothing なので 何度流しても同じ）。
--      行が入ると sanmon_spend が この3町でも「サーバが バトル1回の数を決める」道（_sanmon_town_cost）に入る（前は 端末から送られた数をそのまま使っていた）。
--      _sanmon_town_cost は この3町を 3 に 固定のまま（2026-11-12-sanmon-noapp-town-cost.sql。変えない）。端末（kit 0.40.0）は min(3, 達成度の数) を出す。
--      ※ 達成度が 100％ のときだけ 端末の「1回 2」と サーバの 3 が ずれる（サーバを min にするか、kit を 3 に固定するかは 全体セッションで決める）。
--   3) スタミナの のこした数（sanmon_pools_cache・sanmon_pools_snap）を 古くして、全員 数えなおす
--      （2026-11-20-sanmon-pools-ledger.sql の手順：数え方を 変えたら `update ... done_ver = -1` と `ver = ver + 1`）。
--      数えなおしは 2分ごとの裏の仕事（cron sanmon-status-cache）で 少しずつ進む。授業中に 流さない（`docs/STAMINA.md`）。
--
-- ■ 流しかた（先生が Supabase の SQL エディタで。1ファイルを 1回。なんど流しても 同じ＝冪等）
--   0) 先に 本番の定義を 確かめる（読むだけ）：
--        select pg_get_functiondef('public._sanmon_pool(text, text)'::regprocedure);
--      2026-11-09-sanmon-town-stamina.sql の 定義（hissan・syousu・suihei・gaisu・karakuri・menseki4・bunsuu4・kawari・rippoutai・bai）と同じなら OK。
--      ちがう when が あるときは、それも 残して この3行だけ 足す。
--   1) このファイルを 流す。
--   2) 確かめる：
--        select public._sanmon_pool('ookiikazu', 'yomi-oku'), public._sanmon_pool('oresen', 'henka-trend'), public._sanmon_pool('kakudo', 'imi-hiraki');  -- bignum / graph / angle
--        select town, count(*) from public.sanmon_town_skill where town in ('bignum','graph','angle') group by 1;  -- 29 / 30 / 27
--
-- ■ もとに戻す（この変更だけを 取りけす）
--     delete from public.sanmon_town_skill where town in ('bignum', 'graph', 'angle');
--     -- _sanmon_pool を 2026-11-09-sanmon-town-stamina.sql の 定義に もどす（下の 3行を 外した版）。そのあと 手順 3) を もう一度

-- 1) アプリの正解が どこにたまるか
create or replace function public._sanmon_pool(p_app text, p_skill text)
returns text language sql immutable set search_path to '' as $$
  select case p_app
    when 'hissan' then case when p_skill ~ '^hissan-\d-1$' then 'div1' when p_skill ~ '^hissan-\d-[23]$' then 'div2' else 'app:hissan' end
    when 'syousu' then 'app:syousu'  -- 項目の表（sanmon_skill_town）で上書きする
    when 'suihei' then 'suihei' when 'gaisu' then 'rounding' when 'karakuri' then 'calcrules' when 'menseki4' then 'area'
    when 'bunsuu4' then 'fraction' when 'kawari' then 'change' when 'rippoutai' then 'solid' when 'bai' then 'ratio'
    -- 2026-12-12：大きい数・折れ線グラフ・角の単元アプリ
    when 'ookiikazu' then 'bignum' when 'oresen' then 'graph' when 'kakudo' then 'angle'
    else null end
$$;
revoke all on function public._sanmon_pool(text, text) from public, anon, authenticated;

-- 2) 町 → 練習の項目（kit のカタログから。node scripts/export-town-skills.mjs の bignum・graph・angle の行）
insert into public.sanmon_town_skill (town, app_id, skill_id) values
('bignum','ookiikazu','yomi-man'),
('bignum','ookiikazu','yomi-oku'),
('bignum','ookiikazu','yomi-chou'),
('bignum','ookiikazu','yomi-table'),
('bignum','ookiikazu','yomi-word'),
('bignum','ookiikazu','shikumi-place'),
('bignum','ookiikazu','shikumi-sum'),
('bignum','ookiikazu','shikumi-collect'),
('bignum','ookiikazu','shikumi-view'),
('bignum','ookiikazu','shikumi-word'),
('bignum','ookiikazu','shikumi-explain'),
('bignum','ookiikazu','suuchoku-read'),
('bignum','ookiikazu','suuchoku-place'),
('bignum','ookiikazu','suuchoku-scale'),
('bignum','ookiikazu','bai-10'),
('bignum','ookiikazu','bai-tenth'),
('bignum','ookiikazu','bai-mix'),
('bignum','ookiikazu','bai-word'),
('bignum','ookiikazu','kurabe-sign'),
('bignum','ookiikazu','kurabe-sign2'),
('bignum','ookiikazu','kurabe-make'),
('bignum','ookiikazu','kurabe-near'),
('bignum','ookiikazu','kurabe-cond'),
('bignum','ookiikazu','keisan-unit'),
('bignum','ookiikazu','keisan-addsub'),
('bignum','ookiikazu','keisan-mul'),
('bignum','ookiikazu','keisan-kufuu'),
('bignum','ookiikazu','keisan-hissan'),
('bignum','ookiikazu','keisan-word'),
('graph','oresen','yomi-axis'),
('graph','oresen','yomi-tick'),
('graph','oresen','yomi-value'),
('graph','oresen','yomi-maxmin'),
('graph','oresen','yomi-diff'),
('graph','oresen','yomi-word'),
('graph','oresen','henka-trend'),
('graph','oresen','henka-tap'),
('graph','oresen','henka-slope'),
('graph','oresen','henka-amount'),
('graph','oresen','henka-word'),
('graph','oresen','kaku-scale'),
('graph','oresen','kaku-dots'),
('graph','oresen','kaku-line'),
('graph','oresen','kaku-full'),
('graph','oresen','kaku-use'),
('graph','oresen','kufuu-wave'),
('graph','oresen','kufuu-omit'),
('graph','oresen','kufuu-two'),
('graph','oresen','kufuu-word'),
('graph','oresen','erabu-choose'),
('graph','oresen','erabu-axis'),
('graph','oresen','erabu-combo'),
('graph','oresen','erabu-explain'),
('graph','oresen','erabu-word'),
('graph','oresen','hyou-read'),
('graph','oresen','hyou-find'),
('graph','oresen','hyou-total'),
('graph','oresen','hyou-tally'),
('graph','oresen','hyou-word'),
('angle','kakudo','imi-hiraki'),
('angle','kakudo','imi-nagasa'),
('angle','kakudo','imi-choku'),
('angle','kakudo','imi-kaiten'),
('angle','kakudo','imi-kentou'),
('angle','kakudo','imi-explain'),
('angle','kakudo','hakaru-scale'),
('angle','kakudo','hakaru-read'),
('angle','kakudo','hakaru-measure'),
('angle','kakudo','hakaru-order'),
('angle','kakudo','ookii-plus'),
('angle','kakudo','ookii-minus'),
('angle','kakudo','ookii-which'),
('angle','kakudo','ookii-measure'),
('angle','kakudo','kaku-angle'),
('angle','kakudo','kaku-reflex'),
('angle','kakudo','kaku-tri'),
('angle','kakudo','kaku-order'),
('angle','kakudo','jougi-know'),
('angle','kakudo','jougi-add'),
('angle','kakudo','jougi-sub'),
('angle','kakudo','jougi-make'),
('angle','kakudo','keisan-line'),
('angle','kakudo','keisan-cross'),
('angle','kakudo','keisan-around'),
('angle','kakudo','keisan-clock'),
('angle','kakudo','keisan-word')
on conflict (town, app_id, skill_id) do nothing;

-- 3) スタミナの のこした数を 古くする（全員 数えなおす。授業中に 流さない）
update public.sanmon_pools_cache set done_ver = -1;
update public.sanmon_pools_snap set ver = ver + 1;
