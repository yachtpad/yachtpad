create table if not exists account_plans (
  user_id text primary key references "user" (id) on delete cascade,
  plan text not null check (plan in ('personal', 'professional', 'brokerage'))
);

create table if not exists desk_links (
  id text primary key,
  brokerage_id text not null references "user" (id) on delete cascade,
  professional_id text not null references "user" (id) on delete cascade,
  status text not null check (status in ('pending', 'active')),
  created_at timestamptz not null default now(),
  unique (brokerage_id, professional_id)
);

create index if not exists desk_links_professional_idx on desk_links (professional_id);
