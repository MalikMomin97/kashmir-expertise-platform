-- Categories become plain names the shop can edit, and each service can carry the shop's own ID.
alter table services drop constraint services_need_approval, drop constraint services_category_check;
update services set category = case category when 'printing' then 'Printing' when 'design' then 'Design' when 'cards' then 'Cards' when 'gifts' then 'Gifts' when 'csc' then 'CSC services' else category end;
alter table services
  add column code text not null default '',
  add constraint services_category_check check (length(category) between 2 and 60),
  -- A service that asks customers for identity documents still cannot be switched on without a recorded approval.
  add constraint services_need_approval check (documents = '[]'::jsonb or not active or approval_ref <> '');
create unique index services_code on services (code) where code <> '';
