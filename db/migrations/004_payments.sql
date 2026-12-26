-- Phase 4: gateway payments, invoices, settings, daily checks
alter table topups drop constraint topups_provider_check,
  add constraint topups_provider_check check (provider in ('test','razorpay')),
  add column gateway_order_id text unique,
  add column gateway_payment_id text unique,
  add column gateway_paid_at timestamptz;
create table settings (id boolean primary key default true check (id), value jsonb not null);
insert into settings(value) values ('{}');
create table invoice_counters (year text primary key, last integer not null);
create table invoices (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  entry_id bigint not null unique references wallet_entries(id),
  order_id uuid not null references orders(id),
  total_paise integer not null check (total_paise > 0),
  details jsonb not null,
  issued_at timestamptz not null default now()
);
create index invoices_order on invoices(order_id);
create table payment_checks (
  day date primary key,
  payments integer not null, matched integer not null,
  differences jsonb not null default '[]',
  checked_at timestamptz not null default now()
);
alter table settings enable row level security;
alter table invoice_counters enable row level security;
alter table invoices enable row level security;
alter table payment_checks enable row level security;
