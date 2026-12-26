alter table users add column wallet_paise integer not null default 0 check (wallet_paise >= 0);
alter table orders
  add column refunded_paise integer not null default 0 check (refunded_paise >= 0),
  add column cancelled_at timestamptz,
  add column cancelled_by text check (cancelled_by in ('customer','shop')),
  add column cancel_reason text not null default '',
  add constraint orders_refund_limit check (refunded_paise <= coalesce(price_paise, 0));

create table topups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id),
  amount_paise integer not null check (amount_paise > 0),
  provider text not null check (provider in ('test')),
  status text not null default 'pending' check (status in ('pending','paid','failed','expired')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  settled_at timestamptz
);
create index topups_user on topups(user_id, created_at desc);

create table quotes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  price_paise integer not null check (price_paise > 0),
  note text not null default '',
  expires_at timestamptz not null,
  status text not null default 'sent' check (status in ('sent','accepted','declined','expired')),
  created_by uuid not null references users(id),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index quotes_one_open on quotes(order_id) where status = 'sent';
create index quotes_order on quotes(order_id, created_at desc);

create table wallet_entries (
  id bigint generated always as identity primary key,
  user_id uuid not null references users(id),
  type text not null check (type in ('topup','charge','refund','manual_credit','manual_debit')),
  amount_paise integer not null,
  balance_after integer not null check (balance_after >= 0),
  order_id uuid references orders(id),
  topup_id uuid unique references topups(id),
  reason text not null default '',
  created_by uuid references users(id),
  request_id uuid unique,
  created_at timestamptz not null default now(),
  check (case when type in ('charge','manual_debit') then amount_paise < 0 else amount_paise > 0 end),
  check (type not in ('charge','refund') or order_id is not null),
  check (type <> 'topup' or topup_id is not null),
  check (type not in ('manual_credit','manual_debit') or (created_by is not null and reason <> ''))
);
create index wallet_entries_user on wallet_entries(user_id, id desc);
create unique index wallet_one_charge on wallet_entries(order_id) where type = 'charge';

create function wallet_entries_are_permanent() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'Wallet entries cannot be changed or deleted. Add a correcting entry.'; end $$;
create trigger wallet_entries_permanent before update or delete on wallet_entries
  for each row execute function public.wallet_entries_are_permanent();

alter table topups enable row level security;
alter table quotes enable row level security;
alter table wallet_entries enable row level security;
