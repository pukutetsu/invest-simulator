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
