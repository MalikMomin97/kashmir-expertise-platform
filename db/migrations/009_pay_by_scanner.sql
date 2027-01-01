-- Customers pay for each order by UPI scanner. The shop checks its UPI app and marks the order as paid.
-- Entries made before this moved money in a wallet; new ones only record what was paid or returned.
alter table orders
  add column paid_claim_at timestamptz,
  add column refund_due_paise integer not null default 0 check (refund_due_paise >= 0);
alter table wallet_entries add column method text not null default 'wallet' check (method in ('wallet','upi'));
