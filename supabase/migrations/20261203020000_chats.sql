create table chats (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade,
  title text not null, messages jsonb not null, updated_at timestamptz not null default now()
);
create index on chats (user_id, updated_at desc);
alter table chats enable row level security;
