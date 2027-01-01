-- A deleted order that had payments keeps only what its wallet entries and invoices point to.
alter table orders add column deleted_at timestamptz;
alter table orders add constraint orders_deleted_only_cancelled check (deleted_at is null or status = 'cancelled');
