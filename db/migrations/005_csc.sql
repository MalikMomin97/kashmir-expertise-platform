-- Phase 5: CSC services. Nothing here can be switched on without a recorded approval.
alter table services drop constraint services_category_check,
  add constraint services_category_check check (category in ('printing','design','cards','gifts','csc')),
  add column documents jsonb not null default '[]',
  add column consent_text text not null default '',
  add column approval_ref text not null default '',
  add constraint services_need_approval check (category <> 'csc' or not active or approval_ref <> '');

create table visit_services (
  id uuid primary key default gen_random_uuid(),
  name text not null, description text not null default '',
  documents jsonb not null default '[]',
  approval_ref text not null default '',
  active boolean not null default false,
  sort integer not null default 0,
  constraint visits_need_approval check (not active or approval_ref <> '')
);
create table visit_slots (
  id uuid primary key default gen_random_uuid(),
  starts_at timestamptz not null unique,
  capacity integer not null check (capacity between 1 and 50),
  open boolean not null default true
);
create sequence booking_number start 501;
create table bookings (
  id uuid primary key default gen_random_uuid(),
  number integer not null unique default nextval('booking_number'),
  user_id uuid not null references users(id),
  visit_service_id uuid not null references visit_services(id),
  slot_id uuid not null references visit_slots(id),
  status text not null default 'booked' check (status in ('booked','attended','missed','cancelled')),
  cancel_reason text not null default '',
  created_at timestamptz not null default now()
);
create unique index bookings_once on bookings(user_id, slot_id) where status = 'booked';
create index bookings_slot on bookings(slot_id);
alter table visit_services enable row level security;
alter table visit_slots enable row level security;
alter table bookings enable row level security;

insert into visit_services(name, description, documents, sort) values
 ('Aadhaar enrolment or update', 'Visit us for enrolment or to update your details.', '["Existing Aadhaar, if you have one","Proof of identity, such as passport or voter ID","Proof of address"]', 10),
 ('PAN card help', 'Help with a new PAN or a correction.', '["Proof of identity","Proof of address","Proof of date of birth","Recent photograph"]', 20),
 ('Passport application help', 'Help filling in the application. You complete any verification yourself.', '["Proof of address","Proof of date of birth"]', 30),
 ('Government certificates', 'Help applying for certificates.', '["Proof of identity","Proof of address"]', 40);

insert into services(name, category, description, pricing, fields, active, sort, documents, consent_text) values
 ('New PAN card', 'csc', 'We prepare and submit your application through an authorised PAN agency.',
  '{"mode":"fixed","basePaise":15000,"minPaise":0,"unitLabel":"application","maxQuantity":1}',
  '[{"key":"name","label":"Full name as on Aadhaar","type":"text","required":true,"options":[]},{"key":"print","label":"Name to print on PAN","type":"text","required":true,"options":[]},{"key":"dob","label":"Date of birth","type":"text","required":true,"options":[]},{"key":"father","label":"Father''s full name","type":"text","required":true,"options":[]}]',
  false, 200,
  '[{"key":"photo","label":"Passport-size photo","required":true},{"key":"signature","label":"Signature","required":true},{"key":"identity","label":"Proof of identity","required":true},{"key":"address","label":"Proof of address","required":true},{"key":"birth","label":"Proof of date of birth","required":true}]',
  'I am the applicant, or I have the applicant''s permission. I agree that Kashmir Expertise may use these details and documents to prepare and submit this PAN application through an authorised agency.'),
 ('PAN card correction', 'csc', 'We prepare and submit your correction through an authorised PAN agency.',
  '{"mode":"fixed","basePaise":15000,"minPaise":0,"unitLabel":"application","maxQuantity":1}',
  '[{"key":"name","label":"Full name as on Aadhaar","type":"text","required":true,"options":[]},{"key":"change","label":"What needs correcting","type":"select","required":true,"options":[{"label":"Name","addPaise":0},{"label":"Father''s name","addPaise":0},{"label":"Date of birth","addPaise":0},{"label":"Photo or signature","addPaise":0},{"label":"More than one","addPaise":0}]},{"key":"correct","label":"Correct details","type":"text","required":true,"options":[]}]',
  false, 210,
  '[{"key":"pan","label":"Copy of current PAN","required":true},{"key":"photo","label":"Passport-size photo","required":true},{"key":"signature","label":"Signature","required":true},{"key":"identity","label":"Proof of identity","required":true},{"key":"proof","label":"Proof of the correct details","required":true}]',
  'I am the applicant, or I have the applicant''s permission. I agree that Kashmir Expertise may use these details and documents to prepare and submit this PAN correction through an authorised agency.');
