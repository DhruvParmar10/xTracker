begin;

alter table items
  add column if not exists last_premium_due_date date;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'items_last_premium_due_check'
      and conrelid = 'public.items'::regclass
  ) then
    alter table items
      add constraint items_last_premium_due_check
      check (
        last_premium_due_date is null
        or (
          (issue_date is null or last_premium_due_date >= issue_date)
          and last_premium_due_date <= expiry_date
        )
      );
  end if;
end;
$$;

commit;
