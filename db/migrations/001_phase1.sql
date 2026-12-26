create table users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  mobile text not null constraint users_mobile_key unique,
  email text not null constraint users_email_key unique check (email = lower(email)),
  password_hash text not null,
  shop_name text,
  role text not null default 'customer' check (role in ('customer','staff','owner')),
  status text not null default 'active' check (status in ('active','blocked')),
  created_at timestamptz not null default now()
);
create table sessions (
  token_hash text primary key,
  user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index sessions_user on sessions(user_id);
create table password_resets (
  token_hash text primary key,
  user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create table rate_events (
  key text not null,
  created_at timestamptz not null default now()
);
create index rate_events_key on rate_events(key, created_at);
create table services (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null check (category in ('printing','design','cards','gifts')),
  description text not null default '',
  pricing jsonb not null,
  fields jsonb not null default '[]',
  active boolean not null default true,
  sort integer not null default 0,
  updated_at timestamptz not null default now()
);
create sequence order_number start 1001;
create table orders (
  id uuid primary key,
  number integer not null unique default nextval('order_number'),
  user_id uuid not null references users(id),
  service_id uuid not null references services(id),
  service_name text not null,
  input jsonb not null,
  summary jsonb not null default '[]',
  notes text not null default '',
  price_paise integer check (price_paise >= 0),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid','paid','partly_refunded','refunded')),
  status text not null default 'draft' check (status in
    ('draft','quote_requested','quote_sent','received','design_approval','in_progress','ready','completed','cancelled')),
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_user on orders(user_id, updated_at desc);
create index orders_status on orders(status, submitted_at desc);
create table files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id),
  order_id uuid references orders(id) on delete set null,
  name text not null,
  mime text not null,
  size integer not null check (size > 0 and size <= 20971520),
  path text not null unique,
  status text not null default 'pending' check (status in ('pending','ready')),
  created_at timestamptz not null default now()
);
create index files_order on files(order_id);
create index files_user on files(user_id, created_at);

-- Supabase exposes public tables over its own API. RLS with no policies closes that door;
-- the app connects as the table owner and checks permissions itself.
alter table users enable row level security;
alter table sessions enable row level security;
alter table password_resets enable row level security;
alter table rate_events enable row level security;
alter table services enable row level security;
alter table orders enable row level security;
alter table files enable row level security;
