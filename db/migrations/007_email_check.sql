-- New customers confirm their email before they can sign in. Everyone who already has an account counts as confirmed.
alter table users add column email_verified_at timestamptz;
update users set email_verified_at = now();
create table email_checks (
  token_hash text primary key,
  user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index email_checks_user on email_checks(user_id);
alter table email_checks enable row level security;
