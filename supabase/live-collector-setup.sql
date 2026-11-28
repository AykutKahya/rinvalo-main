-- Apply only after review/tests. No existing account or prediction tables are modified.
create table if not exists public.rinvalo_live_feed (
  id integer primary key check (id=1),
  scores jsonb not null default '{}'::jsonb,
  rounds jsonb not null default '{}'::jsonb,
  coverage jsonb not null default '{}'::jsonb,
  checked_at timestamptz
);
alter table public.rinvalo_live_feed enable row level security;
revoke all on public.rinvalo_live_feed from public, anon, authenticated;
grant select on public.rinvalo_live_feed to anon, authenticated;
grant select,insert,update on public.rinvalo_live_feed to service_role;
create policy rinvalo_live_read on public.rinvalo_live_feed for select to anon,authenticated using (id=1);
insert into public.rinvalo_live_feed(id) values (1) on conflict do nothing;

create table if not exists public.rinvalo_live_worker (
  id integer primary key check(id=1),
  token text not null default (gen_random_uuid()::text || gen_random_uuid()::text),
  lease uuid,
  leased_until timestamptz not null default '-infinity',
  last_start timestamptz not null default '-infinity'
);
alter table public.rinvalo_live_worker enable row level security;
revoke all on public.rinvalo_live_worker from public,anon,authenticated;
grant select,insert,update on public.rinvalo_live_worker to service_role;
insert into public.rinvalo_live_worker(id) values(1) on conflict do nothing;

create function public.rinvalo_claim_live_worker(p_token text,p_lease uuid) returns boolean language plpgsql security invoker set search_path='' as $$
begin
  update public.rinvalo_live_worker set lease=p_lease,leased_until=now()+interval '90 seconds',last_start=now()
    where id=1 and token=p_token and leased_until<now() and last_start<now()-interval '55 seconds';
  return found;
end;$$;
create function public.rinvalo_finish_live_worker(p_lease uuid,p_scores jsonb,p_rounds jsonb,p_coverage jsonb,p_checked_at timestamptz) returns boolean language plpgsql security invoker set search_path='' as $$
begin
  perform 1 from public.rinvalo_live_worker where id=1 and lease=p_lease and leased_until>now() for update;
  if not found then return false; end if;
  update public.rinvalo_live_feed set scores=p_scores,rounds=p_rounds,coverage=p_coverage,checked_at=p_checked_at where id=1;
  return found;
end;$$;
create function public.rinvalo_release_live_worker(p_lease uuid) returns void language sql security invoker set search_path='' as $$
  update public.rinvalo_live_worker set lease=null, leased_until='-infinity' where id=1 and lease=p_lease;
$$;
revoke all on function public.rinvalo_claim_live_worker(text,uuid), public.rinvalo_finish_live_worker(uuid,jsonb,jsonb,jsonb,timestamptz), public.rinvalo_release_live_worker(uuid) from public,anon,authenticated;
grant execute on function public.rinvalo_claim_live_worker(text,uuid), public.rinvalo_finish_live_worker(uuid,jsonb,jsonb,jsonb,timestamptz), public.rinvalo_release_live_worker(uuid) to service_role;
-- Cron and realtime publication are enabled separately after worker smoke tests.
