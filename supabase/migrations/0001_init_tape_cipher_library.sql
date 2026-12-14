-- Mirror of applied Supabase migration: init_tape_cipher_library
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.packs (
  id bigint generated always as identity primary key,
  slug text not null unique,
  name text not null check (char_length(trim(name)) > 0),
  description text not null default '',
  accent_color text not null default '#E85D2A',
  is_default boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists packs_sort_idx on public.packs (sort_order, id);

create table if not exists public.tracks (
  id bigint generated always as identity primary key,
  pack_id bigint not null references public.packs(id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0),
  storage_path text not null unique,
  original_filename text not null,
  mime_type text not null default 'audio/mp4',
  file_size_bytes integer not null default 0 check (file_size_bytes >= 0),
  duration_seconds numeric(6, 2) check (duration_seconds is null or duration_seconds > 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists tracks_pack_id_sort_idx on public.tracks (pack_id, sort_order, id);

grant select on public.packs, public.tracks to anon, authenticated;
revoke insert, update, delete on public.packs, public.tracks from anon, authenticated;

alter table public.packs enable row level security;
alter table public.tracks enable row level security;

create policy "Public can read packs"
  on public.packs for select to anon, authenticated using (true);

create policy "Public can read tracks"
  on public.tracks for select to anon, authenticated using (true);
