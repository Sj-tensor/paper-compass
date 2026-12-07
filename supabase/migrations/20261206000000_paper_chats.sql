-- One saved chat per user and paper. No foreign key to papers: you can chat with any arXiv paper.
create table paper_chats (
  user_id uuid not null references auth.users on delete cascade, paper_id text not null,
  messages jsonb not null, updated_at timestamptz not null default now(), primary key (user_id, paper_id)
);
alter table paper_chats enable row level security;
