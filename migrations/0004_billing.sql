-- Stripe billing state, written by the webhook at /api/stripe/webhook.
-- Additive only: the app before this change ignores these tables.

create table if not exists billing_subscriptions (
  user_id                text primary key references "user" (id) on delete cascade,
  stripe_customer_id     text not null,
  stripe_subscription_id text unique,
  stripe_item_id         text,
  plan                   text check (plan in ('professional', 'brokerage')),
  billing_interval       text check (billing_interval in ('monthly', 'yearly')),
  status                 text not null,
  quantity               integer,
  cancel_at_period_end   boolean not null default false,
  current_period_end     timestamptz,
  paid_through           timestamptz,
  last_event_at          bigint not null default 0,
  updated_at             timestamptz not null default now()
);

create index if not exists billing_subscriptions_customer_idx on billing_subscriptions (stripe_customer_id);

create table if not exists stripe_events (
  id          text primary key,
  type        text not null,
  received_at timestamptz not null default now()
);
