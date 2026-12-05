-- Push notifications for alerts (works with the app closed): each member's browsers / phones that agreed
-- to notifications. The site saves a subscription when the member turns notifications on; the alert
-- check (scanner/alerts.py) sends to them with the service key and drops ones the browser has retired.
-- Members see and change only their own. Safe to run again.
create table if not exists public.push_subscriptions (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique check (char_length(endpoint) between 10 and 1000 and endpoint like 'https://%'),
  p256dh text not null check (char_length(p256dh) between 20 and 200),
  auth text not null check (char_length(auth) between 8 and 100),
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;

-- At most 10 devices per member.
create or replace function public.push_limit() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.push_subscriptions where user_id = new.user_id) >= 10 then
    delete from public.push_subscriptions where id = (select id from public.push_subscriptions where user_id = new.user_id order by created_at limit 1);
  end if;
  return new;
end $$;
drop trigger if exists push_limit on public.push_subscriptions;
create trigger push_limit before insert on public.push_subscriptions for each row execute function public.push_limit();

drop policy if exists "members own push subscriptions" on public.push_subscriptions;
create policy "members own push subscriptions" on public.push_subscriptions for all
  using (user_id = auth.uid() and public.is_member())
  with check (user_id = auth.uid() and public.is_member());

grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;
