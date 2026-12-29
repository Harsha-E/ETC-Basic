-- ============================================================
-- ETC Live Drop — Supabase Schema (run once in SQL Editor)
-- ============================================================

-- 1. Drops table (prompts, links, assets, notes)
create table if not exists public.drops (
    id          uuid primary key default gen_random_uuid(),
    type        text not null check (type in ('prompt', 'link', 'asset', 'note')),
    status      text not null default 'draft' check (status in ('draft', 'live')),
    title       text not null,
    tag         text not null default '',
    content     text not null default '',
    url         text not null default '',
    file_name   text not null default '',
    file_type   text not null default '',
    file_size   bigint not null default 0,
    asset_mode  text not null default '' check (asset_mode in ('', 'url', 'storage', 'inline')),
    inline_data text not null default '',
    pinned      boolean not null default false,
    created_by  uuid default auth.uid(),
    created_at  timestamptz not null default now(),
    sent_at     timestamptz
);

create index if not exists drops_status_sent_at_idx
    on public.drops (status, sent_at desc nulls last, created_at desc);

-- 2. Explicit Data API grants + Row Level Security
grant select on table public.drops to anon;
grant select, insert, update, delete on table public.drops to authenticated;

alter table public.drops enable row level security;

-- Visitors can ONLY read live drops (staged drafts stay completely hidden)
drop policy if exists "Visitors read live drops" on public.drops;
create policy "Visitors read live drops"
    on public.drops
    for select
    to anon
    using (status = 'live');

-- Mentors (signed-in users) can manage all drops.
-- IMPORTANT: In Supabase Auth -> Sign In / Providers, disable "Allow new users to sign up"
-- and create only your mentor account(s) manually.
drop policy if exists "Mentors read all drops" on public.drops;
create policy "Mentors read all drops"
    on public.drops
    for select
    to authenticated
    using (true);

drop policy if exists "Mentors insert drops" on public.drops;
create policy "Mentors insert drops"
    on public.drops
    for insert
    to authenticated
    with check (true);

drop policy if exists "Mentors update drops" on public.drops;
create policy "Mentors update drops"
    on public.drops
    for update
    to authenticated
    using (true)
    with check (true);

drop policy if exists "Mentors delete drops" on public.drops;
create policy "Mentors delete drops"
    on public.drops
    for delete
    to authenticated
    using (true);

-- 3. Enable Realtime on public.drops
do $$
begin
    if not exists (
        select 1
        from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = 'drops'
    ) then
        alter publication supabase_realtime add table public.drops;
    end if;
end $$;

-- 4. Public storage bucket for uploaded assets
insert into storage.buckets (id, name, public)
values ('drops', 'drops', true)
on conflict (id) do nothing;

drop policy if exists "Public read drops bucket" on storage.objects;
create policy "Public read drops bucket"
    on storage.objects
    for select
    to anon, authenticated
    using (bucket_id = 'drops');

drop policy if exists "Mentors upload drops bucket" on storage.objects;
create policy "Mentors upload drops bucket"
    on storage.objects
    for insert
    to authenticated
    with check (bucket_id = 'drops');

drop policy if exists "Mentors update drops bucket" on storage.objects;
create policy "Mentors update drops bucket"
    on storage.objects
    for update
    to authenticated
    using (bucket_id = 'drops')
    with check (bucket_id = 'drops');

drop policy if exists "Mentors delete drops bucket" on storage.objects;
create policy "Mentors delete drops bucket"
    on storage.objects
    for delete
    to authenticated
    using (bucket_id = 'drops');
