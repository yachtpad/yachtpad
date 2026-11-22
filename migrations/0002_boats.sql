create table if not exists boats (
  id         text primary key,
  user_id    text not null,
  data       text not null,
  updated_at timestamptz not null default now()
);

create index if not exists boats_user_id_idx on boats (user_id);
