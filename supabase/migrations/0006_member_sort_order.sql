begin;

alter table members
  add column if not exists sort_order integer not null default 0;

with ranked as (
  select id, row_number() over (order by name asc, created_at asc, id asc) as rn
  from members
)
update members
set sort_order = ranked.rn
from ranked
where members.id = ranked.id
  and members.sort_order = 0;

commit;
