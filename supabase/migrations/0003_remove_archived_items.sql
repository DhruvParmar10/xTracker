begin;

delete from items
where status = 'archived';

drop index if exists idx_items_expiry_date;

alter table items
  drop column if exists status;

create index if not exists idx_items_expiry_date
  on items (expiry_date);

drop type if exists item_status;

commit;
