create extension if not exists vector with schema extensions;

create table papers (
  id text primary key,              -- arXiv id
  title text not null, abstract text not null, authors text not null,
  category text not null, field text not null, year int not null,
  cited_by int not null default 0,
  embedding extensions.vector(384) not null
);
create index on papers using hnsw (embedding extensions.vector_cosine_ops);
create index on papers (field);

create table citations (citing text references papers, cited text references papers, primary key (citing, cited));
create index on citations (cited);

create table profiles (
  user_id uuid primary key references auth.users on delete cascade,
  name text not null, university text not null default '', scholar_url text not null default '',
  openalex_id text, interests text[] not null, fields text[] not null,
  own_papers text[] not null default '{}',
  embeddings extensions.vector(384)[] not null
);

create table chunks (
  paper_id text not null, idx int not null, page int not null, section text not null, text text not null,
  embedding extensions.vector(384) not null, primary key (paper_id, idx)
);

-- Only the API (direct connection) touches these tables. RLS with no policies blocks the public REST API.
alter table papers enable row level security;
alter table citations enable row level security;
alter table profiles enable row level security;
alter table chunks enable row level security;
