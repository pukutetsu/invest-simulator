-- Run in the administrator's Supabase SQL editor.
select day, language, source, screen,
       sum(total) filter (where event='open') as opens,
       sum(total) filter (where event='calculate') as calculations,
       sum(total) filter (where event='export') as excel_exports
from investment_private.usage_daily
group by day, language, source, screen
order by day desc, language, source, screen;

select id, day, language, topic, message, status
from investment_private.feedback
order by day desc, id desc;
