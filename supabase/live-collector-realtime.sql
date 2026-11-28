-- Public scores only, never the private worker/lease table.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='rinvalo_live_feed') then
    alter publication supabase_realtime add table public.rinvalo_live_feed;
  end if;
end $$;
