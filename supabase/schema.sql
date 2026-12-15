-- Run this once in Supabase Dashboard > SQL Editor.
create extension if not exists pgcrypto;
create table if not exists public.app_secrets (
  name text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.productions (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  status text not null default 'script_ready',
  trend jsonb,
  script jsonb not null,
  video_url text,
  render_data jsonb,
  instagram_media_id text,
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  published_at timestamptz
);
alter table public.app_secrets enable row level security;
alter table public.productions enable row level security;
-- No anon/authenticated policies are intentionally created. The app uses its
-- server-only Supabase service-role key and protects every API route with admin login.
create index if not exists productions_created_at_idx on public.productions(created_at desc);

alter table public.productions add column if not exists instagram_container_id text;

-- Free video provider (Agnes AI)
alter table public.productions add column if not exists agnes_video_id text;

-- Multi-provider scene generation metadata is stored in render_data (jsonb).
-- The legacy agnes_video_id column remains for backward compatibility.
