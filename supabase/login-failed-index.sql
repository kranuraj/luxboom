-- Faster failed-sign-in checks: the sign-in page's failure report counts recent failures per username
-- and per network (app/actions.ts reportLoginFailure). These two small indexes cover exactly those
-- counts, so they stay quick as the security log grows. No code waits on this. Safe to run again.
create index if not exists security_events_login_user
  on public.security_events (username, at desc) where event = 'login_failed';
create index if not exists security_events_login_ip
  on public.security_events (ip, at desc) where event = 'login_failed';
