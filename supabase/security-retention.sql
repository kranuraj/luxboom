-- Keeps the security and usage log (security_events: chart views, copy / developer-tools attempts,
-- sign-in limits…) for 12 months, as the Privacy notice says. Agreements to the Terms of use are kept
-- in their own table and are not touched. Runs weekly on Supabase's scheduler. Safe to run again.
select cron.unschedule(jobid) from cron.job where jobname = 'luxboom-security-retention';
select cron.schedule(
  'luxboom-security-retention',
  '17 21 * * 0', -- Sundays 02:47 IST
  $$delete from public.security_events where at < now() - interval '12 months'$$
);
