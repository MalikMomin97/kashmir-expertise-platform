-- The six groups customers see. The category stays as a finer filter inside each group.
alter table services add column section text not null default 'Other Services'
  constraint services_section_check check (section in ('Printing Service','Online Forms','Gift Items','Designing','Govt Forms','Other Services'));
update services set section = case
  when category = 'Gifts' or name in ('Customised Gift Printing','Photo Frame Printing','Customised Mug / Gift') then 'Gift Items'
  when category in ('Printing','Cards','Printing / Photocopy') or (category = 'Graphic Design / Media' and name like '%Printing') or name = 'Event Printing / Material' then 'Printing Service'
  when category in ('Design','Graphic Design / Media') then 'Designing'
  when category like 'Passport%' or category like 'Parivahan%' or category like 'PAN %' or category like 'Aadhaar%' or category like 'Government%' or category in ('CSC / Government Schemes','CSC services') then 'Govt Forms'
  when category in ('Job / Recruitment Forms','Education / Admission','Business / Registration') or name in ('Online Form Filling','Online Application Tracking') then 'Online Forms'
  else 'Other Services' end;
