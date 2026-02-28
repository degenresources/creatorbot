create table if not exists kol_profiles (
  id uuid primary key default gen_random_uuid(),
  telegram_id text unique not null,
  telegram_username text,
  wallet_pubkey text not null,
  wallet_secret_enc text not null,
  x_handle text,
  is_verified boolean default false,
  created_at timestamptz default now()
);

create table if not exists kol_captcha (
  telegram_id text primary key,
  question text not null,
  answer text not null,
  passed boolean default false,
  created_at timestamptz default now()
);

create table if not exists quest_submissions (
  id uuid primary key default gen_random_uuid(),
  telegram_id text not null,
  comment_url text not null,
  status text default 'pending',
  created_at timestamptz default now()
);

create table if not exists quests (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  reward_usdc numeric not null,
  min_followers integer not null,
  status text default 'active',
  created_at timestamptz default now()
);

create table if not exists brand_profiles (
  id uuid primary key default gen_random_uuid(),
  wallet_pubkey text unique,
  email text unique,
  brand_name text not null,
  twitter_url text not null,
  telegram_handle text not null,
  escrow_pubkey text,
  escrow_secret_enc text,
  login_method text not null,
  created_at timestamptz default now()
);
