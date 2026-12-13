create type member_role as enum ('admin', 'member');
create type item_status as enum ('active', 'archived');
create type notification_channel as enum ('whatsapp', 'email');
create type notification_status as enum ('sent', 'failed');

create or replace function update_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table members (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users (id) on delete set null,
  name text not null,
  whatsapp_number text check (whatsapp_number ~ '^\+[1-9][0-9]{7,14}$'),
  email text unique,
  role member_role not null default 'member',
  has_alerts_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  default_offsets int[] not null default '{60,30,15,7,1}'
    check (cardinality(default_offsets) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table items (
  id uuid primary key default gen_random_uuid(),
  owner_member_id uuid not null references members (id) on delete restrict,
  category_id uuid references categories (id) on delete set null,
  title text not null,
  id_last4 text check (id_last4 ~ '^[A-Za-z0-9]{1,4}$'),
  issue_date date,
  expiry_date date not null,
  offsets_override int[]
    check (offsets_override is null or cardinality(offsets_override) > 0),
  status item_status not null default 'active',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint items_expiry_after_issue_check
    check (issue_date is null or expiry_date >= issue_date)
);

create table item_watchers (
  item_id uuid not null references items (id) on delete cascade,
  member_id uuid not null references members (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (item_id, member_id)
);

create table item_files (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references items (id) on delete cascade,
  storage_path text not null,
  mime_type text,
  created_at timestamptz not null default now()
);

create table renewals (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references items (id) on delete cascade,
  old_expiry date not null,
  new_expiry date not null,
  renewed_at timestamptz not null default now(),
  constraint renewals_new_expiry_after_old_check check (new_expiry > old_expiry)
);

create table notification_logs (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references items (id) on delete cascade,
  member_id uuid not null references members (id) on delete cascade,
  expiry_date date not null,
  days_before int not null,
  channel notification_channel not null,
  status notification_status not null,
  provider_msg_id text,
  sent_at timestamptz not null default now()
);

create index idx_items_owner_member_id on items (owner_member_id);
create index idx_items_category_id on items (category_id);
create index idx_items_expiry_date on items (expiry_date) where status = 'active';
create index idx_item_watchers_member_id on item_watchers (member_id);
create index idx_item_files_item_id on item_files (item_id);
create index idx_renewals_item_id on renewals (item_id);
create index idx_notification_logs_member_id on notification_logs (member_id);

create unique index idx_notification_logs_dedupe
  on notification_logs (item_id, member_id, expiry_date, days_before, channel)
  where status = 'sent';

create trigger trg_members_updated_at before update on members
  for each row execute function update_updated_at();
create trigger trg_categories_updated_at before update on categories
  for each row execute function update_updated_at();
create trigger trg_items_updated_at before update on items
  for each row execute function update_updated_at();

alter table members enable row level security;
alter table categories enable row level security;
alter table items enable row level security;
alter table item_watchers enable row level security;
alter table item_files enable row level security;
alter table renewals enable row level security;
alter table notification_logs enable row level security;
