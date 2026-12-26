-- Phase 3: tracking, designs, messages, delivery, tickets, staff, email, activity log
alter table users add column permissions jsonb not null default '[]',
  add column totp_secret text, add column totp_pending text, add column totp_last_step bigint not null default 0,
  add column terms_version text, add column terms_accepted_at timestamptz;
alter table sessions add column verified boolean not null default true;

alter table orders
  add column assigned_to uuid references users(id),
  add column expected_date date,
  add column delivery_state text not null default 'collection' check (delivery_state in ('collection','requested','priced','confirmed')),
  add column delivery_address text not null default '',
  add column delivery_paise integer check (delivery_paise >= 0),
  add column delivery_paid_paise integer not null default 0 check (delivery_paid_paise >= 0),
  add column consent_text text not null default '',
  add column consent_at timestamptz,
  drop constraint orders_refund_limit,
  add constraint orders_refund_limit check (refunded_paise <= coalesce(price_paise, 0) + delivery_paid_paise);

create table order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references orders(id) on delete cascade,
  status text not null,
  note text not null default '',
  created_by uuid references users(id),
  created_at timestamptz not null default now()
);
create index order_events_order on order_events(order_id, id);
insert into order_events(order_id, status, created_at) select id, status, coalesce(cancelled_at, submitted_at) from orders where submitted_at is not null;

create sequence ticket_number start 101;
create table tickets (
  id uuid primary key default gen_random_uuid(),
  number integer not null unique default nextval('ticket_number'),
  user_id uuid not null references users(id),
  subject text not null,
  status text not null default 'open' check (status in ('open','answered','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tickets_user on tickets(user_id, updated_at desc);
create table messages (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references orders(id) on delete cascade,
  ticket_id uuid references tickets(id) on delete cascade,
  user_id uuid not null references users(id),
  body text not null,
  internal boolean not null default false,
  created_at timestamptz not null default now(),
  check ((order_id is null) <> (ticket_id is null))
);
create index messages_order on messages(order_id, created_at);
create index messages_ticket on messages(ticket_id, created_at);

alter table files
  add column kind text not null default 'customer' check (kind in ('customer','design','result','message')),
  add column doc_key text,
  add column message_id uuid references messages(id) on delete set null,
  add column delete_after timestamptz,
  drop constraint files_status_check,
  add constraint files_status_check check (status in ('pending','ready','deleted'));
create index files_message on files(message_id);

create table designs (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  version integer not null,
  file_id uuid not null unique references files(id),
  note text not null default '',
  status text not null default 'sent' check (status in ('sent','approved','changes','replaced')),
  feedback text not null default '',
  created_by uuid not null references users(id),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  unique (order_id, version)
);
create unique index designs_one_open on designs(order_id) where status = 'sent';
create unique index designs_one_approved on designs(order_id) where status = 'approved';

alter table wallet_entries drop constraint wallet_entries_type_check, drop constraint wallet_entries_check, drop constraint wallet_entries_check1;
alter table wallet_entries
  add constraint wallet_entries_type_check check (type in ('topup','charge','delivery_charge','refund','manual_credit','manual_debit')),
  add constraint wallet_entries_sign check (case when type in ('charge','delivery_charge','manual_debit') then amount_paise < 0 else amount_paise > 0 end),
  add constraint wallet_entries_order check (type not in ('charge','delivery_charge','refund') or order_id is not null);
create unique index wallet_one_delivery_charge on wallet_entries(order_id) where type = 'delivery_charge';

create table emails (
  key text primary key,
  recipient text not null, subject text not null, body text not null,
  status text not null default 'waiting' check (status in ('waiting','sending','sent','failed')),
  attempts integer not null default 0,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create table activity_log (
  id bigint generated always as identity primary key,
  user_id uuid references users(id),
  action text not null, record text not null, detail text not null default '',
  created_at timestamptz not null default now()
);
create function activity_log_is_permanent() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'The activity log cannot be changed or deleted.'; end $$;
create trigger activity_log_permanent before update or delete on activity_log for each row execute function public.activity_log_is_permanent();

alter table order_events enable row level security;
alter table tickets enable row level security;
alter table messages enable row level security;
alter table designs enable row level security;
alter table emails enable row level security;
alter table activity_log enable row level security;
