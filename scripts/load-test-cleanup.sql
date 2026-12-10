-- 負荷テスト（scripts/load-test.mjs）のあとしまつ。Supabase の SQL エディタか execute_sql で流す。
-- 消すのは「負荷テストが作った行」と「デモの学級の子のセーブ・部屋」だけ。本物の学級の記録・セーブには さわらない。
-- デモの子は ふだん SANMON のセーブも 部屋も 持たない（デモモードは サーバに送らない）ので、デモの学級のぶんは ぜんぶ 消してよい。

-- 1) 記録：device_key が loadtest- ではじまるもの（日ごとの集計は トリガーが 引き算する）
delete from public.learning_event where device_key like 'loadtest-%';
-- 2) スタミナを使った記録（バトルの始まり）
delete from public.sanmon_spend where event_id like 'lt-battle-%';
-- 3) デモの学級の対戦の部屋
delete from public.sanmon_duel where class_id in (select id from public.classes where is_demo);
-- 4) デモの子のセーブ（テストが入れた 合成のセーブ）
delete from public.sanmon_save where student_id in (select s.id from public.students s join public.classes c on c.id = s.class_id where c.is_demo);

-- 確かめ（どれも 0 になる）
select
  (select count(*) from public.learning_event where device_key like 'loadtest-%') as events_left,
  (select count(*) from public.sanmon_spend where event_id like 'lt-battle-%') as spends_left,
  (select count(*) from public.sanmon_duel where class_id in (select id from public.classes where is_demo)) as duels_left,
  (select count(*) from public.sanmon_save where student_id in (select s.id from public.students s join public.classes c on c.id = s.class_id where c.is_demo)) as saves_left;
