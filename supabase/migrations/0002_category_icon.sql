alter table categories
  add column if not exists icon text;

alter table categories
  drop constraint if exists categories_icon_check;

alter table categories
  add constraint categories_icon_check
  check (icon is null or (char_length(icon) <= 40 and icon ~ '^[a-z0-9-]+$'));
