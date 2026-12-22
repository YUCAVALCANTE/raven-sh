-- Raven.sh: tabela do progresso na nuvem, no mesmo projeto Supabase dos outros jogos da Code Fauna
-- (a conta é a mesma; cada jogo guarda o próprio progresso numa tabela).
-- Rode no SQL Editor do Supabase (New query -> cole -> Run). Pode rodar de novo sem problema.

------------------------------------------------------------------------------------------
-- 1. Progresso de quem entra com Google, GitHub ou Microsoft (cada pessoa só lê e grava a própria linha)
------------------------------------------------------------------------------------------
create table if not exists public.progresso_sh (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  dados      jsonb not null default '{}'::jsonb,
  atualizado timestamptz not null default now()
);
-- limite de tamanho: o progresso das missões, com previsões, erros recentes e revisão, cabe com folga em 200 KB
alter table public.progresso_sh drop constraint if exists progresso_sh_tamanho;
alter table public.progresso_sh add constraint progresso_sh_tamanho check (pg_column_size(dados) < 200000);

-- o projeto não dá permissão automática a tabela nova: o grant é explícito, além das regras de linha
grant select, insert, update, delete on public.progresso_sh to authenticated;
alter table public.progresso_sh enable row level security;

drop policy if exists "ler o proprio progresso" on public.progresso_sh;
create policy "ler o proprio progresso" on public.progresso_sh
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "criar o proprio progresso" on public.progresso_sh;
create policy "criar o proprio progresso" on public.progresso_sh
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "atualizar o proprio progresso" on public.progresso_sh;
create policy "atualizar o proprio progresso" on public.progresso_sh
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "apagar o proprio progresso" on public.progresso_sh;
create policy "apagar o proprio progresso" on public.progresso_sh
  for delete to authenticated using (auth.uid() = user_id);

------------------------------------------------------------------------------------------
-- 2. Apagar a própria conta: a mesma função dos outros jogos (idêntica, pode rodar de novo).
--    O progresso de todos os jogos e os certificados somem junto (on delete cascade).
------------------------------------------------------------------------------------------
create or replace function public.apagar_minha_conta()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'é preciso estar logado';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;
revoke all on function public.apagar_minha_conta() from public, anon;
grant execute on function public.apagar_minha_conta() to authenticated;

------------------------------------------------------------------------------------------
-- 3. Certificado com código (base comum do hub, docs/certificados.md). As tabelas e funções já existem
--    (code-fauna-tudo.sql). O Raven.sh guarda as missões como objeto { id: { concluida: true, ... } }
--    em dados.missoes; o curso fecha com os 11 consoles (10 mundos + projeto final). Ao acrescentar missões, suba o mínimo.
------------------------------------------------------------------------------------------
insert into public.certificado_cursos (jogo, sigla, curso_pt, curso_en, tabela, chave, campo_ok, minimo)
values ('sh', 'RSH', 'Raven.sh · Linux, Git e DevOps', 'Raven.sh · Linux, Git and DevOps', 'progresso_sh', 'missoes', 'concluida', 11)
on conflict (jogo) do update set curso_pt = excluded.curso_pt, curso_en = excluded.curso_en,
  tabela = excluded.tabela, chave = excluded.chave, campo_ok = excluded.campo_ok, minimo = excluded.minimo;

-- 4. Métricas anônimas: a tabela eventos já aceita jogo = 'sh' (code-fauna-tudo.sql). Nada a fazer aqui.
