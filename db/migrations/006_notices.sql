-- Notifications for the owner and staff: a list behind the bell, and alerts on their computers.
create table notices (
  id bigint generated always as identity primary key,
  user_id uuid not null references users(id) on delete cascade,
  title text not null, body text not null default '', link text not null,
  read_at timestamptz,
  pushed boolean not null default false,
  created_at timestamptz not null default now()
);
create index notices_user on notices(user_id, id desc);
create index notices_waiting on notices(id) where not pushed;
-- A computer belongs to one sign-in: signing out, a new password or a block stops its alerts.
create table push_devices (
  endpoint text primary key,
  session_hash text not null references sessions(token_hash) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  keys jsonb not null,
  created_at timestamptz not null default now()
);
create index push_devices_user on push_devices(user_id);
create index push_devices_session on push_devices(session_hash);
create table push_keys (one boolean primary key default true check (one), public_key text not null, private_key text not null);
alter table notices enable row level security;
alter table push_devices enable row level security;
alter table push_keys enable row level security;
