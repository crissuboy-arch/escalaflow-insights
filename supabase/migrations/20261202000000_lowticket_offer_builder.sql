-- Construtor de ofertas low ticket (produto principal + 3 order bumps + 4
-- bônus) — schema aditivo. Não toca em projects, checkout, collected_ads,
-- ebooks, playbooks nem em nenhuma tabela/miner existente. Esta migração é
-- só o schema (Fase 1 do plano "ScalaFlow -> plataforma de infoprodutos
-- low ticket") — nenhuma UI/server function usa estas tabelas ainda.
--
-- Todas por-utilizador (RLS user_id = auth.uid()), igual ao padrão já usado
-- em viral_pages/viral_reels/etc. (20261104000000_facebook_viral_module.sql).

-- 1. Oferta low ticket (1 por projeto) — ligada a um projects existente.
create table if not exists public.ofertas_lowticket (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  titulo text not null default '',
  promessa text,
  preco text,
  preco_ancora text,
  garantia text,
  url_referencia text,              -- página analisada que inspirou a oferta
  sinais_referencia jsonb,          -- stack de valor / preço / bônus extraídos da URL
  status text not null default 'pendente',   -- pendente | processando | pronta | erro
  erro_mensagem text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ofertas_lowticket_project_unique unique (project_id)
);
create index if not exists idx_ofertas_lowticket_user on public.ofertas_lowticket (user_id, created_at desc);
create index if not exists idx_ofertas_lowticket_project on public.ofertas_lowticket (project_id);

-- 2. Itens da oferta: exatamente 1 'principal' + 3 'order_bump' + 4 'bonus'
-- por oferta (a contagem é validada na aplicação, não aqui — manter o
-- schema simples e deixar a regra de negócio no server function).
create table if not exists public.oferta_itens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  oferta_id uuid not null references public.ofertas_lowticket(id) on delete cascade,
  tipo text not null,                -- principal | order_bump | bonus
  posicao integer not null default 0,
  titulo text not null default '',
  preco text,
  gatilho_psicologico text,
  conteudo jsonb not null default '{}'::jsonb,
  status text not null default 'pendente',   -- pendente | processando | pronto | erro
  erro_mensagem text,
  entregavel_id uuid,                -- fk lógica para entregaveis.id (ver abaixo; sem FK cruzada por ordem de criação)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (oferta_id, tipo, posicao)
);
create index if not exists idx_oferta_itens_user on public.oferta_itens (user_id);
create index if not exists idx_oferta_itens_oferta on public.oferta_itens (oferta_id, tipo, posicao);

-- 3. Entregáveis (PDF/kit gerado para um item da oferta).
create table if not exists public.entregaveis (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  oferta_item_id uuid not null references public.oferta_itens(id) on delete cascade,
  tipo text not null,                -- ebook | atividade | kit_imprimivel
  conteudo jsonb not null default '{}'::jsonb,
  pdf_url text,
  paginas integer,
  status text not null default 'pendente',   -- pendente | processando | pronto | erro
  erro_mensagem text,
  custo_estimado_usd numeric(10,4),
  custo_real_usd numeric(10,4),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_entregaveis_user on public.entregaveis (user_id);
create index if not exists idx_entregaveis_item on public.entregaveis (oferta_item_id);
create index if not exists idx_entregaveis_status on public.entregaveis (status) where status in ('pendente', 'processando');

alter table public.oferta_itens
  add constraint oferta_itens_entregavel_fk foreign key (entregavel_id)
  references public.entregaveis(id) on delete set null;

-- 4. Mockups / capas / imagens de apresentação.
create table if not exists public.mockups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  oferta_item_id uuid not null references public.oferta_itens(id) on delete cascade,
  tipo text not null,                -- capa | mockup_livro | mockup_dispositivo | apresentacao
  image_url text,
  provider text not null default 'pinklogic',   -- gemini | pinklogic
  status text not null default 'pendente',   -- pendente | processando | pronto | erro
  erro_mensagem text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_mockups_user on public.mockups (user_id);
create index if not exists idx_mockups_item on public.mockups (oferta_item_id);

-- 5. Razão de custo de IA (complementa ai_history, não substitui).
create table if not exists public.ai_cost_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  module text not null,
  provider text not null,
  modelo text not null,
  tokens_estimados integer,
  custo_estimado_usd numeric(10,4),
  custo_real_usd numeric(10,4),
  created_at timestamptz not null default now()
);
create index if not exists idx_ai_cost_ledger_user on public.ai_cost_ledger (user_id, created_at desc);
create index if not exists idx_ai_cost_ledger_project on public.ai_cost_ledger (project_id);

-- RLS: todas as tabelas, dono apenas (select/insert/update/delete).
alter table public.ofertas_lowticket enable row level security;
alter table public.oferta_itens enable row level security;
alter table public.entregaveis enable row level security;
alter table public.mockups enable row level security;
alter table public.ai_cost_ledger enable row level security;

drop policy if exists "ofertas_lowticket: owner full access" on public.ofertas_lowticket;
create policy "ofertas_lowticket: owner full access" on public.ofertas_lowticket
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "oferta_itens: owner full access" on public.oferta_itens;
create policy "oferta_itens: owner full access" on public.oferta_itens
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "entregaveis: owner full access" on public.entregaveis;
create policy "entregaveis: owner full access" on public.entregaveis
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "mockups: owner full access" on public.mockups;
create policy "mockups: owner full access" on public.mockups
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "ai_cost_ledger: owner full access" on public.ai_cost_ledger;
create policy "ai_cost_ledger: owner full access" on public.ai_cost_ledger
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 6. Consistência de propriedade entre user_id e os registos relacionados.
-- A RLS "owner full access" acima só garante que cada LINHA pertence a
-- quem a lê/escreve; não impede, por si só, que uma linha nova referencie
-- (por oferta_id/oferta_item_id/project_id) um registo-pai pertencente a
-- OUTRO utilizador. Os triggers abaixo fecham essa lacuna: todo
-- insert/update exige que o user_id da linha coincida com o user_id do
-- registo-pai referenciado.

create or replace function public.lowticket_check_oferta_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.project_id is not null and not exists (
    select 1 from public.projects p where p.id = new.project_id and p.user_id = new.user_id
  ) then
    raise exception 'ofertas_lowticket.user_id não corresponde ao dono do project_id referenciado';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_ofertas_lowticket_owner on public.ofertas_lowticket;
create trigger trg_ofertas_lowticket_owner
  before insert or update on public.ofertas_lowticket
  for each row execute function public.lowticket_check_oferta_owner();

create or replace function public.lowticket_check_item_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.ofertas_lowticket o where o.id = new.oferta_id and o.user_id = new.user_id
  ) then
    raise exception 'oferta_itens.user_id não corresponde ao dono da oferta_lowticket referenciada';
  end if;
  if new.entregavel_id is not null and not exists (
    select 1 from public.entregaveis e
    where e.id = new.entregavel_id
      and e.user_id = new.user_id
      and e.oferta_item_id = new.id
  ) then
    raise exception 'entregavel_id deve pertencer ao próprio item e utilizador';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_oferta_itens_owner on public.oferta_itens;
create trigger trg_oferta_itens_owner
  before insert or update on public.oferta_itens
  for each row execute function public.lowticket_check_item_owner();

-- Mesma checagem para entregaveis e mockups: ambos referenciam
-- oferta_item_id, por isso partilham uma única função.
create or replace function public.lowticket_check_item_child_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.oferta_itens i where i.id = new.oferta_item_id and i.user_id = new.user_id
  ) then
    raise exception 'user_id não corresponde ao dono do oferta_item_id referenciado';
  end if;
  if TG_TABLE_NAME = 'entregaveis' and exists (
    select 1 from public.oferta_itens i
    where i.entregavel_id = new.id
      and (i.id <> new.oferta_item_id or i.user_id <> new.user_id)
  ) then
    raise exception 'entregável referenciado não pode ser transferido para outro item';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_entregaveis_owner on public.entregaveis;
create trigger trg_entregaveis_owner
  before insert or update on public.entregaveis
  for each row execute function public.lowticket_check_item_child_owner();

drop trigger if exists trg_mockups_owner on public.mockups;
create trigger trg_mockups_owner
  before insert or update on public.mockups
  for each row execute function public.lowticket_check_item_child_owner();

create or replace function public.lowticket_check_cost_ledger_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.project_id is not null and not exists (
    select 1 from public.projects p where p.id = new.project_id and p.user_id = new.user_id
  ) then
    raise exception 'ai_cost_ledger.user_id não corresponde ao dono do project_id referenciado';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_ai_cost_ledger_owner on public.ai_cost_ledger;
create trigger trg_ai_cost_ledger_owner
  before insert or update on public.ai_cost_ledger
  for each row execute function public.lowticket_check_cost_ledger_owner();

-- Trigger functions are internal; block direct invocation by API roles.
revoke all on function public.lowticket_check_oferta_owner() from public, anon, authenticated;
revoke all on function public.lowticket_check_item_owner() from public, anon, authenticated;
revoke all on function public.lowticket_check_item_child_owner() from public, anon, authenticated;
revoke all on function public.lowticket_check_cost_ledger_owner() from public, anon, authenticated;
