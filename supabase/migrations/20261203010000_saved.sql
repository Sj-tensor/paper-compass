create table saved (
  user_id uuid references auth.users on delete cascade, paper_id text references papers on delete cascade,
  created_at timestamptz not null default now(), primary key (user_id, paper_id)
);
alter table saved enable row level security;
