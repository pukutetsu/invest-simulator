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
