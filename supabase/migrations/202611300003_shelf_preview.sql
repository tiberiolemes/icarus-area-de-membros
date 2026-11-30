begin;

-- Prévia do site nos itens da Prateleira fora do GitHub: a imagem de compartilhamento (og:image) do site, copiada pela Edge
-- shelf para o bucket público icarus-brand com o prefixo shelf/. O nome do arquivo leva o começo do SHA-256 da imagem e um
-- sufixo aleatório, então nunca se repete. preview_checked_at marca a última consulta (ou a reserva dela), como github_checked_at.
alter table public.shelf_items
  add column preview_path text check (preview_path ~ '^shelf/[0-9a-f]{16}-[0-9a-f]{8}\.(png|jpg|webp|gif)$'),
  add column preview_checked_at timestamptz;

-- Arquivos que nenhum item usa mais (item excluído, link trocado, imagem substituída ou envio que chegou tarde): a próxima
-- rodada da Edge shelf os apaga do bucket. tried_at é a última tentativa; a que falha tenta de novo em 1 h.
create table app_private.shelf_preview_trash (
  path text primary key check (path ~ '^shelf/[0-9a-f]{16}-[0-9a-f]{8}\.(png|jpg|webp|gif)$'),
  tried_at timestamptz
);
alter table app_private.shelf_preview_trash enable row level security;
revoke all on table app_private.shelf_preview_trash from public, anon, authenticated, service_role;

-- Na tabela, para valer em qualquer gravação: link novo tira na hora a prévia do link antigo, e o caminho que sai da linha
-- (por troca ou exclusão) vai para a lixeira.
create function app_private.shelf_item_preview() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.url is distinct from old.url then
    new.preview_path := null;
    new.preview_checked_at := null;
  end if;
  if old.preview_path is not null and (tg_op = 'DELETE' or new.preview_path is distinct from old.preview_path) then
    insert into app_private.shelf_preview_trash(path) values (old.preview_path) on conflict do nothing;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke execute on function app_private.shelf_item_preview() from public, anon, authenticated, service_role;
create trigger shelf_item_preview before update or delete on public.shelf_items for each row execute function app_private.shelf_item_preview();

-- A prévia chega com até 1 MB e pode ser GIF. Só as Edges gravam neste bucket, e a upload continua limitando a 500 KB o que
-- o painel envia. Preserve o contrato do bucket e interrompa a atualização se ele tiver sido reconfigurado.
update storage.buckets set file_size_limit = 1048576, allowed_mime_types = array['image/png', 'image/webp', 'image/svg+xml', 'image/jpeg', 'image/gif']
where id = 'icarus-brand' and public and file_size_limit = 512000 and allowed_mime_types = array['image/png', 'image/webp', 'image/svg+xml', 'image/jpeg'];
do $$
begin
  if not exists(select 1 from storage.buckets where id = 'icarus-brand' and public and file_size_limit = 1048576
      and allowed_mime_types = array['image/png', 'image/webp', 'image/svg+xml', 'image/jpeg', 'image/gif']) then
    raise exception 'O bucket icarus-brand está com outra configuração. Confira o bucket antes de habilitar a prévia da Prateleira.';
  end if;
end $$;

-- Recriada a partir de 202611300002_shelf.sql. O item ganha preview_path, só fora do GitHub, e github_due (o nome fica,
-- porque o frontend publicado depende dele) passa a cobrir também a prévia vencida de site publicado e a lixeira por apagar.
create or replace function app_private.shelf_json(p_admin boolean default false) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('name', b.shelf_name, 'intro', b.shelf_intro,
    'github_due', app_private.module_enabled('shelf') and (
      exists(select 1 from public.shelf_items where status = 'published' and github_repo is not null
        and (github_checked_at is null or github_checked_at < now() - interval '24 hours'))
      or exists(select 1 from public.shelf_items where status = 'published' and github_repo is null
        and (preview_checked_at is null or preview_checked_at < now() - interval '24 hours'))
      or exists(select 1 from app_private.shelf_preview_trash where tried_at is null or tried_at < now() - interval '1 hour')),
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name)
        || case when p_admin then jsonb_build_object('item_count', (select count(*) from public.shelf_items i where i.category_id = c.id)) else '{}' end
        order by lower(c.name), c.id)
      from public.shelf_categories c
      where p_admin or exists(select 1 from public.shelf_items i where i.category_id = c.id and i.status = 'published')), '[]'::jsonb),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'url', i.url, 'kind', i.kind, 'category_id', i.category_id,
        'description', i.description, 'uses', to_jsonb(i.uses), 'alternative_to', i.alternative_to, 'getting_started', i.getting_started,
        'level', i.level, 'requirements', to_jsonb(i.requirements), 'cost', i.cost, 'tested', i.tested, 'featured', i.featured,
        'github', case when i.github_repo is not null then jsonb_build_object('repo', i.github_repo, 'stars', i.github_stars, 'pushed_at', i.github_pushed_at) end,
        'preview_path', case when i.github_repo is null then i.preview_path end)
        || case when p_admin then jsonb_build_object('status', i.status) else '{}' end
        order by i.order_index, i.id)
      from public.shelf_items i where p_admin or i.status = 'published'), '[]'::jsonb))
  from app_private.installation_brand b where b.singleton
$$;
revoke execute on function app_private.shelf_json(boolean) from public, anon, authenticated, service_role;

-- Só a Edge shelf, como app_shelf_github_claim, com limite próprio de 30 rodadas por minuto na instalação. Reserva até 5
-- sites publicados sem consulta há 24 h, gravando a consulta como 23 h atrás (outra rodada não os pega por 1 h, e a rodada
-- que morre antes do save os deixa vencer de novo em 1 h), e entrega até 50 arquivos da lixeira, marcados como tentados.
-- Antes, a varredura: arquivo shelf/ com mais de 1 dia que nenhum item usa (envio de rodada que morreu antes do save, ou
-- save que falhou sem resposta) entra na lixeira; e caminho que um item voltou a usar (o link voltou ao de antes durante
-- uma rodada) sai dela, porque não é lixo.
create function public.app_shelf_preview_claim() returns jsonb language plpgsql security definer set search_path = '' as $$
declare items jsonb; trash jsonb;
begin
  perform app_private.throttle(md5('shelf-preview')::uuid, 'shelf_preview', 30);
  if not app_private.module_enabled('shelf') then return '{"items":[],"trash":[]}'::jsonb; end if;
  with picked as (
    select id from public.shelf_items
    where status = 'published' and github_repo is null and (preview_checked_at is null or preview_checked_at < now() - interval '24 hours')
    order by preview_checked_at nulls first, order_index, id limit 5 for update skip locked
  ), claimed as (
    update public.shelf_items i set preview_checked_at = now() - interval '23 hours' from picked where i.id = picked.id
    returning i.id, i.url, i.preview_path, i.order_index
  )
  -- Caminho cujo arquivo sumiu do bucket (apagado à mão, ou pela lixeira de outra rodada durante uma troca de link) sai
  -- nulo: a Edge envia a imagem de novo e o gatilho leva o caminho morto à lixeira.
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'url', c.url, 'path', case when exists(select 1 from storage.objects o
      where o.bucket_id = 'icarus-brand' and o.name = c.preview_path) then c.preview_path end) order by c.order_index, c.id), '[]'::jsonb)
    into items from claimed c;
  insert into app_private.shelf_preview_trash(path)
  select o.name from storage.objects o
  where o.bucket_id = 'icarus-brand' and o.name ~ '^shelf/[0-9a-f]{16}-[0-9a-f]{8}\.(png|jpg|webp|gif)$' and o.created_at < now() - interval '1 day'
    and not exists(select 1 from public.shelf_items i where i.preview_path = o.name)
  on conflict do nothing;
  delete from app_private.shelf_preview_trash t where exists(select 1 from public.shelf_items i where i.preview_path = t.path);
  with picked as (
    select path from app_private.shelf_preview_trash t where (tried_at is null or tried_at < now() - interval '1 hour')
      and not exists(select 1 from public.shelf_items i where i.preview_path = t.path)
    order by path limit 50 for update skip locked
  ), claimed as (
    update app_private.shelf_preview_trash t set tried_at = now() from picked where t.path = picked.path returning t.path
  )
  select coalesce(jsonb_agg(path order by path), '[]'::jsonb) into trash from claimed;
  return jsonb_build_object('items', items, 'trash', trash);
end $$;

-- p_results traz um resultado por item reservado: {id,url,path} com o caminho enviado (ou o atual, quando a imagem é a
-- mesma), {id,url,path:null} para site sem imagem, ou {id,url,retry:true}, que só adia 1 h sem tirar a imagem. Só grava
-- no site cujo link ainda é o reservado; o arquivo enviado que não grava vai para a lixeira. p_removed são os arquivos da
-- lixeira já apagados do bucket. Devolve quantos itens mudaram de imagem.
create function public.app_shelf_preview_save(p_results jsonb, p_removed text[] default '{}') returns integer language plpgsql security definer set search_path = '' as $$
declare r jsonb; item_id uuid; new_path text; old_path text; saved integer := 0;
  path_format constant text := '^shelf/[0-9a-f]{16}-[0-9a-f]{8}\.(png|jpg|webp|gif)$';
begin
  if jsonb_typeof(p_results) is distinct from 'array' or p_removed is null
    or exists(select 1 from unnest(p_removed) p where p is null or p !~ path_format) then
    perform app_private.fail('Resultado da prévia inválido.');
  end if;
  for r in select x from jsonb_array_elements(p_results) x loop
    if jsonb_typeof(r) <> 'object' or jsonb_typeof(r->'id') is distinct from 'string' or jsonb_typeof(r->'url') is distinct from 'string'
      -- Entre parênteses: o IF do PL/pgSQL acaba no primeiro then fora deles.
      or (case when r ? 'retry' then r->'retry' <> 'true' or r - array['id', 'url', 'retry'] <> '{}'
        else not r ? 'path' or r - array['id', 'url', 'path'] <> '{}'
          or not (jsonb_typeof(r->'path') = 'null' or (jsonb_typeof(r->'path') = 'string' and r->>'path' ~ path_format)) end) then
      perform app_private.fail('Resultado da prévia inválido.');
    end if;
    begin
      item_id := (r->>'id')::uuid;
    exception when others then
      perform app_private.fail('Resultado da prévia inválido.');
    end;
    if r ? 'retry' then
      update public.shelf_items set preview_checked_at = now() - interval '23 hours' where id = item_id and url = r->>'url' and github_repo is null;
      continue;
    end if;
    new_path := r->>'path';
    select preview_path into old_path from public.shelf_items where id = item_id and url = r->>'url' and github_repo is null for update;
    if found then
      -- O gatilho leva o caminho anterior à lixeira.
      update public.shelf_items set preview_path = new_path, preview_checked_at = now() where id = item_id;
      if old_path is distinct from new_path then saved := saved + 1; end if;
    elsif new_path is not null then
      insert into app_private.shelf_preview_trash(path) values (new_path) on conflict do nothing;
    end if;
  end loop;
  delete from app_private.shelf_preview_trash where path = any(p_removed);
  return saved;
end $$;

revoke execute on function public.app_shelf_preview_claim(), public.app_shelf_preview_save(jsonb, text[]) from public, anon, authenticated, service_role;
grant execute on function public.app_shelf_preview_claim(), public.app_shelf_preview_save(jsonb, text[]) to service_role;

notify pgrst, 'reload schema';

commit;
