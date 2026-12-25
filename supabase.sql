-- Execute este script no SQL Editor do seu projeto Supabase.
create extension if not exists pgcrypto;

create table if not exists public.materials (
  id uuid primary key default gen_random_uuid(),
  patrimonio text not null unique,
  nome text not null,
  sala text not null check (sala in ('Sala de mergulho','Sala de incêndio','Sala de SAPA','Sala de Motores','Escritório')),
  quantidade integer not null default 0 check (quantidade >= 0),
  serie text,
  estado text default 'Bom',
  descricao text,
  foto_url text,
  estoque_minimo integer not null default 0,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.materials(id) on delete cascade,
  tipo text not null check (tipo in ('entrada','saida')),
  quantidade integer not null check (quantidade > 0),
  observacao text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

alter table public.materials enable row level security;
alter table public.stock_movements enable row level security;

drop policy if exists "Usuários autenticados podem consultar materiais" on public.materials;
drop policy if exists "Usuários autenticados podem inserir materiais" on public.materials;
drop policy if exists "Usuários autenticados podem editar materiais" on public.materials;
drop policy if exists "Usuários autenticados podem excluir materiais" on public.materials;
create policy "Usuários autenticados podem consultar materiais" on public.materials for select to authenticated using (true);
create policy "Usuários autenticados podem inserir materiais" on public.materials for insert to authenticated with check (true);
create policy "Usuários autenticados podem editar materiais" on public.materials for update to authenticated using (true) with check (true);
create policy "Usuários autenticados podem excluir materiais" on public.materials for delete to authenticated using (true);

drop policy if exists "Usuários autenticados podem consultar movimentações" on public.stock_movements;
drop policy if exists "Usuários autenticados podem inserir movimentações" on public.stock_movements;
create policy "Usuários autenticados podem consultar movimentações" on public.stock_movements for select to authenticated using (true);
create policy "Usuários autenticados podem inserir movimentações" on public.stock_movements for insert to authenticated with check (true);

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.materials to authenticated;
grant select, insert on public.stock_movements to authenticated;

-- Bucket público para exibição das fotos. O envio exige autenticação.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('material-photos','material-photos',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=true, file_size_limit=5242880, allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists "Usuários autenticados podem enviar fotos" on storage.objects;
drop policy if exists "Fotos de materiais visíveis publicamente" on storage.objects;
drop policy if exists "Usuários autenticados podem atualizar fotos" on storage.objects;
drop policy if exists "Usuários autenticados podem excluir fotos" on storage.objects;
create policy "Usuários autenticados podem enviar fotos" on storage.objects for insert to authenticated with check (bucket_id='material-photos');
create policy "Fotos de materiais visíveis publicamente" on storage.objects for select to public using (bucket_id='material-photos');
create policy "Usuários autenticados podem atualizar fotos" on storage.objects for update to authenticated using (bucket_id='material-photos') with check (bucket_id='material-photos');
create policy "Usuários autenticados podem excluir fotos" on storage.objects for delete to authenticated using (bucket_id='material-photos');

-- Habilita atualizações em tempo real para os dados de materiais e movimentações.
do $$ begin
  alter publication supabase_realtime add table public.materials;
exception when duplicate_object then null; when others then
  if sqlstate <> '42710' then raise; end if;
end $$;
do $$ begin
  alter publication supabase_realtime add table public.stock_movements;
exception when duplicate_object then null; when others then
  if sqlstate <> '42710' then raise; end if;
end $$;

-- Registra a movimentação e atualiza o saldo na mesma transação.
create or replace function public.record_stock_movement(
  p_material_id uuid,
  p_tipo text,
  p_quantidade integer,
  p_observacao text default null
) returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_saldo integer;
begin
  if auth.uid() is null then
    raise exception 'É necessário estar autenticado.';
  end if;
  if p_tipo not in ('entrada','saida') or p_quantidade is null or p_quantidade <= 0 then
    raise exception 'Tipo ou quantidade de movimentação inválidos.';
  end if;
  select quantidade into v_saldo from public.materials where id = p_material_id for update;
  if not found then raise exception 'Material não encontrado.'; end if;
  if p_tipo = 'saida' and p_quantidade > v_saldo then
    raise exception 'A saída é maior que o saldo disponível.';
  end if;
  update public.materials
     set quantidade = case when p_tipo='entrada' then quantidade+p_quantidade else quantidade-p_quantidade end,
         updated_at = now()
   where id = p_material_id;
  insert into public.stock_movements(material_id,tipo,quantidade,observacao,created_by)
  values (p_material_id,p_tipo,p_quantidade,p_observacao,auth.uid());
end;
$$;
grant execute on function public.record_stock_movement(uuid,text,integer,text) to authenticated;
