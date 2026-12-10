-- DebateArena schema. All access goes through server routes using the secret key.
-- RLS is enabled with NO anon/authenticated policies, so the publishable key cannot read or write tables directly.

create extension if not exists pgcrypto;

create table if not exists public.debates (
  id uuid primary key default gen_random_uuid(),
  owner_hash text not null,
  topic text not null check (char_length(topic) between 3 and 300),
  proposition text not null check (char_length(proposition) between 3 and 400),
  pro_persona text not null,
  con_persona text not null,
  status text not null default 'running' check (status in ('pending','running','judging','completed','failed')),
  current_turn int not null default 0 check (current_turn between 0 and 6),
  is_public boolean not null default true,
  lock_until timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.turns (
  id uuid primary key default gen_random_uuid(),
  debate_id uuid not null references public.debates(id) on delete cascade,
  round int not null check (round between 1 and 3),
  sequence int not null check (sequence between 0 and 5),
  speaker text not null check (speaker in ('pro','con')),
  argument text not null,
  concession text,
  emotion text not null default 'neutral' check (emotion in ('neutral','angry','happy','agree','thinking','surprised')),
  heat int check (heat between 0 and 100),
  model text,
  created_at timestamptz not null default now(),
  unique (debate_id, sequence)
);

create table if not exists public.verdicts (
  debate_id uuid primary key references public.debates(id) on delete cascade,
  score_pro jsonb not null,
  score_con jsonb not null,
  mean_pro numeric(4,2) not null,
  mean_con numeric(4,2) not null,
  winner text not null check (winner in ('pro','con','tie')),
  summary text not null,
  strongest_pro text,
  strongest_con text,
  agreements jsonb not null default '[]',
  uncertainties jsonb not null default '[]',
  model text,
  created_at timestamptz not null default now()
);

create table if not exists public.stances (
  debate_id uuid not null references public.debates(id) on delete cascade,
  identity_hash text not null,
  before_value int check (before_value between 0 and 100),
  after_value int check (after_value between 0 and 100),
  updated_at timestamptz not null default now(),
  primary key (debate_id, identity_hash)
);

create table if not exists public.votes (
  debate_id uuid not null references public.debates(id) on delete cascade,
  identity_hash text not null,
  choice text not null check (choice in ('pro','con','tie')),
  updated_at timestamptz not null default now(),
  primary key (debate_id, identity_hash)
);

create index if not exists debates_public_created_idx on public.debates (is_public, created_at desc);
create index if not exists turns_debate_idx on public.turns (debate_id, sequence);

alter table public.debates enable row level security;
alter table public.turns enable row level security;
alter table public.verdicts enable row level security;
alter table public.stances enable row level security;
alter table public.votes enable row level security;
