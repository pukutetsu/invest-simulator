-- 積立投資シミュレーターと髪型フィット診断を新しい専用Supabaseプロジェクトに設定します。

begin;
create schema if not exists investment_private;
revoke all on schema investment_private from public, anon, authenticated;
create table if not exists investment_private.usage_daily (
  day date not null,
  event text not null check (event in ('open','calculate','export')),
  language text not null check (language in ('ja','en')),
  source text not null check (source in ('direct','x','instagram','youtube','tiktok','other')),
  screen text not null check (screen in ('small','large')),
  total bigint not null default 0,
  primary key(day,event,language,source,screen)
);
create table if not exists investment_private.feedback (
  id bigint generated always as identity primary key,
  day date not null,
  language text not null check(language in ('ja','en')),
  topic text not null check(topic in ('usage','calculation','chart','feature','other')),
  message text not null check(length(message) between 1 and 600),
  status text not null default 'new' check (status in ('new','reviewing','done'))
);
create table if not exists investment_private.feedback_quota (
  day date primary key,
  total integer not null check(total between 1 and 100)
);
alter table investment_private.usage_daily enable row level security;
alter table investment_private.feedback enable row level security;
alter table investment_private.feedback_quota enable row level security;
revoke all on all tables in schema investment_private from public, anon, authenticated;

create or replace function public.invest_record_event(
  event_name text, site_language text, referral text, screen_size text
) returns void language sql security definer set search_path = pg_catalog as $fn$
  insert into investment_private.usage_daily(day,event,language,source,screen,total)
  values ((now() at time zone 'Asia/Tokyo')::date,event_name,site_language,referral,screen_size,1)
  on conflict(day,event,language,source,screen)
  do update set total = investment_private.usage_daily.total + 1;
$fn$;

create or replace function public.invest_send_feedback(site_language text, category text, comments text)
returns void language plpgsql security definer set search_path = pg_catalog as $fn$
declare
  today date := (now() at time zone 'Asia/Tokyo')::date;
  clean text := btrim(comments);
begin
  if clean is null or length(clean) not between 1 and 600 then
    raise exception 'Invalid feedback';
  end if;
  insert into investment_private.feedback_quota(day,total) values(today,1)
  on conflict(day) do update set total = investment_private.feedback_quota.total + 1
    where investment_private.feedback_quota.total < 100;
  if not found then raise exception 'Daily feedback limit reached'; end if;
  insert into investment_private.feedback(day,language,topic,message) values(today,site_language,category,clean);
end;
$fn$;

revoke all on function public.invest_record_event(text,text,text,text) from public, anon, authenticated;
revoke all on function public.invest_send_feedback(text,text,text) from public, anon, authenticated;
grant execute on function public.invest_record_event(text,text,text,text) to anon, authenticated;
grant execute on function public.invest_send_feedback(text,text,text) to anon, authenticated;
commit;

begin;
create schema if not exists hair_private;
revoke all on schema hair_private from public, anon, authenticated;

create table if not exists hair_private.usage_daily (
  day date not null,
  event text not null,
  category text not null,
  total bigint not null default 0 check (total > 0),
  primary key (day, event, category),
  check ((event in ('open','diagnosis','reference','more') and category = 'general')
      or (event = 'concern' and category in ('spread','volume','easy','texture','fringe','length','other')))
);
create table if not exists hair_private.feedback (
  id bigint generated always as identity primary key,
  day date not null,
  category text not null check (category in ('recommendation','questions','links','feature','other')),
  helpfulness text not null check (helpfulness in ('yes','partly','no','unspecified')),
  message text not null check (char_length(message) between 1 and 600),
  status text not null default 'new' check (status in ('new','reviewing','done'))
);
create table if not exists hair_private.feedback_quota (
  day date primary key,
  total integer not null check (total between 1 and 100)
);
alter table hair_private.usage_daily enable row level security;
alter table hair_private.feedback enable row level security;
alter table hair_private.feedback_quota enable row level security;
revoke all on all tables in schema hair_private from public, anon, authenticated;

create or replace function public.hair_record_event(event_name text, event_group text)
returns void language sql security definer set search_path = pg_catalog as $fn$
  insert into hair_private.usage_daily (day,event,category,total)
  values ((now() at time zone 'Asia/Tokyo')::date,event_name,event_group,1)
  on conflict (day,event,category) do update set total = hair_private.usage_daily.total + 1;
$fn$;

create or replace function public.hair_send_feedback(category text, helpfulness text, comments text)
returns void language plpgsql security definer set search_path = pg_catalog as $fn$
declare
  today date := (now() at time zone 'Asia/Tokyo')::date;
  clean text := btrim(comments);
begin
  if clean is null or char_length(clean) not between 1 and 600 then
    raise exception 'Invalid feedback';
  end if;
  insert into hair_private.feedback_quota(day,total) values(today,1)
  on conflict(day) do update set total = hair_private.feedback_quota.total + 1
    where hair_private.feedback_quota.total < 100;
  if not found then raise exception 'Daily feedback limit reached'; end if;
  insert into hair_private.feedback(day,category,helpfulness,message)
  values(today,category,helpfulness,clean);
end;
$fn$;

revoke all on function public.hair_record_event(text,text) from public, anon, authenticated;
revoke all on function public.hair_send_feedback(text,text,text) from public, anon, authenticated;
grant execute on function public.hair_record_event(text,text) to anon, authenticated;
grant execute on function public.hair_send_feedback(text,text,text) to anon, authenticated;
commit;

create extension if not exists pg_cron with schema pg_catalog;

-- Run after enabling Cron in the project.
select cron.schedule(
  'investment-data-retention',
  '30 18 * * *',
  $job$
    delete from investment_private.usage_daily where day < (now() at time zone 'Asia/Tokyo')::date - 89;
    delete from investment_private.feedback where day < (now() at time zone 'Asia/Tokyo')::date - 179;
    delete from investment_private.feedback_quota where day < (now() at time zone 'Asia/Tokyo')::date - 1;
  $job$
);

-- Enable the Supabase Cron integration before running this SQL.
select cron.schedule('hair-fit-data-retention', '15 18 * * *', $job$
  delete from hair_private.usage_daily
  where day <= (now() at time zone 'Asia/Tokyo')::date - 90;
  delete from hair_private.feedback
  where day <= (now() at time zone 'Asia/Tokyo')::date - 180;
  delete from hair_private.feedback_quota
  where day < (now() at time zone 'Asia/Tokyo')::date;
$job$);

notify pgrst, 'reload schema';
