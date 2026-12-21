begin;

do $$
begin
  create type payment_frequency as enum (
    'one_time',
    'yearly',
    'half_yearly',
    'quarterly',
    'monthly'
  );
exception
  when duplicate_object then null;
end;
$$;

alter table items
  add column if not exists amount numeric(12, 2);

alter table items
  add column if not exists payment_frequency payment_frequency not null default 'one_time';

alter table items
  drop constraint if exists items_amount_positive_check;

alter table items
  add constraint items_amount_positive_check
  check (amount is null or amount > 0);

commit;
