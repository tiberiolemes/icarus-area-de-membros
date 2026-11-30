begin;

-- Prateleira: ferramentas e repositórios que a equipe indica. Módulo desligado por padrão, também na instalação que
-- recebe esta migration. Membro lê com o módulo ligado; visitante, pelo portal, com o portal e o módulo ligados; só o
-- admin grava, inclusive com o módulo desligado (ramo else de app_private.module_open).
alter table app_private.installation_modules drop constraint installation_modules_key_check,
  add constraint installation_modules_key_check
    check (key in ('community', 'materials', 'podcasts', 'ranking', 'live_events', 'support', 'help', 'feedback', 'shelf'));
insert into app_private.installation_modules(key, enabled) values ('shelf', false);

alter table app_private.installation_brand
  add column shelf_name text not null default 'Prateleira' check (char_length(shelf_name) between 1 and 40),
  add column shelf_intro text not null default '' check (char_length(shelf_intro) <= 200);

create table public.shelf_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  created_at timestamptz not null default now()
);
create unique index shelf_categories_name_key on public.shelf_categories (lower(name));

-- Os números do GitHub são cache da Edge shelf: github_checked_at marca a última consulta (ou a reserva dela).
create table public.shelf_items (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  url text not null check (char_length(url) <= 500 and url ~ '^https://[^\s/?#@]+([/?#]\S*)?$'),
  kind text not null check (kind in ('app', 'skill', 'terminal', 'library', 'model', 'components', 'mcp', 'plugin', 'data', 'tool')),
  category_id uuid references public.shelf_categories(id) on delete restrict,
  description text not null check (char_length(description) between 1 and 200),
  uses text[] not null default '{}' check (cardinality(uses) <= 3),
  alternative_to text not null default '' check (char_length(alternative_to) <= 80),
  getting_started text not null default '' check (char_length(getting_started) <= 1000),
  level text not null default 'easy' check (level in ('easy', 'medium', 'advanced')),
  requirements text[] not null default '{}' check (cardinality(requirements) <= 6),
  cost text not null default 'free' check (cost in ('free', 'freemium', 'paid')),
  tested boolean not null default false,
  featured boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'published')),
  order_index integer not null default 0,
  github_repo text generated always as (nullif(regexp_replace(substring(url from
    '^https://(?:www\.)?github\.com/([A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9_-][A-Za-z0-9._-]{0,99})(?:[/?#]|$)'), '\.git$', ''), '')) stored,
  github_stars integer check (github_stars >= 0),
  github_pushed_at timestamptz,
  github_checked_at timestamptz,
  created_at timestamptz not null default now()
);

-- Toda leitura e escrita passa pelas RPCs abaixo.
alter table public.shelf_categories enable row level security;
alter table public.shelf_items enable row level security;
revoke all on table public.shelf_categories, public.shelf_items from public, anon, authenticated, service_role;

-- Sem p_admin, o DTO da página: só publicados e só categorias com item publicado. github_due diz se algum item publicado
-- do GitHub passou das 24 h (ou da hora do retry), para a página só chamar a Edge shelf quando houver o que atualizar;
-- com o módulo desligado é falso, como o claim, que não reserva nada.
create function app_private.shelf_json(p_admin boolean default false) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('name', b.shelf_name, 'intro', b.shelf_intro,
    'github_due', app_private.module_enabled('shelf') and exists(select 1 from public.shelf_items where status = 'published' and github_repo is not null
      and (github_checked_at is null or github_checked_at < now() - interval '24 hours')),
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name)
        || case when p_admin then jsonb_build_object('item_count', (select count(*) from public.shelf_items i where i.category_id = c.id)) else '{}' end
        order by lower(c.name), c.id)
      from public.shelf_categories c
      where p_admin or exists(select 1 from public.shelf_items i where i.category_id = c.id and i.status = 'published')), '[]'::jsonb),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'url', i.url, 'kind', i.kind, 'category_id', i.category_id,
        'description', i.description, 'uses', to_jsonb(i.uses), 'alternative_to', i.alternative_to, 'getting_started', i.getting_started,
        'level', i.level, 'requirements', to_jsonb(i.requirements), 'cost', i.cost, 'tested', i.tested, 'featured', i.featured,
        'github', case when i.github_repo is not null then jsonb_build_object('repo', i.github_repo, 'stars', i.github_stars, 'pushed_at', i.github_pushed_at) end)
        || case when p_admin then jsonb_build_object('status', i.status) else '{}' end
        order by i.order_index, i.id)
      from public.shelf_items i where p_admin or i.status = 'published'), '[]'::jsonb))
  from app_private.installation_brand b where b.singleton
$$;
revoke execute on function app_private.shelf_json(boolean) from public, anon, authenticated, service_role;

create function public.app_shelf() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.require_module(app_private.actor(), 'shelf');
  return app_private.shelf_json();
end $$;

create function public.app_portal_shelf() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not app_private.portal_open() then perform app_private.fail('Portal indisponível.'); end if;
  if not app_private.module_enabled('shelf') then perform app_private.fail('Prateleira indisponível.'); end if;
  return app_private.shelf_json();
end $$;

revoke execute on function public.app_shelf(), public.app_portal_shelf() from public, anon, authenticated, service_role;
grant execute on function public.app_shelf() to authenticated;
grant execute on function public.app_portal_shelf() to anon, authenticated;
comment on function public.app_portal_shelf() is 'anon-ok: Prateleira pública, só itens publicados com o portal e o módulo ligados';

-- Painel: tudo, com rascunhos e a contagem de itens por categoria, com o módulo ligado ou não.
create function public.app_admin_shelf() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.require_role(array['admin']);
  return app_private.shelf_json(true);
end $$;

-- As gravações de admin passam pela mesma trava, para os limites de 50 categorias e 200 itens e a posição no fim
-- valerem com duas abas salvando juntas. Os textos são aparados com os espaços de app_admin_save_portal.
create function public.app_admin_save_shelf(p_name text, p_intro text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor_id uuid := app_private.require_role(array['admin']);
  blank constant text := U&'\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\202F\205F\3000';
  new_name text := btrim(p_name, blank);
  new_intro text := btrim(p_intro, blank);
begin
  perform pg_advisory_xact_lock(hashtextextended('icarus.shelf', 0));
  if new_name is null or char_length(new_name) not between 1 and 40 then perform app_private.fail('Informe o nome da página, com até 40 caracteres.'); end if;
  if new_intro is null or char_length(new_intro) > 200 then perform app_private.fail('A frase de apresentação tem até 200 caracteres.'); end if;
  update app_private.installation_brand set shelf_name = new_name, shelf_intro = new_intro
  where singleton and (shelf_name, shelf_intro) is distinct from (new_name, new_intro);
  if found then perform app_private.audit(actor_id, 'save', 'shelf', null); end if;
  return jsonb_build_object('name', new_name, 'intro', new_intro);
end $$;

create function public.app_admin_save_shelf_category(p_id uuid, p_name text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor_id uuid := app_private.require_role(array['admin']);
  new_name text := btrim(p_name, U&'\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\202F\205F\3000');
  row_id uuid := p_id;
  old_name text;
begin
  perform pg_advisory_xact_lock(hashtextextended('icarus.shelf', 0));
  if new_name is null or char_length(new_name) not between 1 and 40 then perform app_private.fail('Informe o nome da categoria, com até 40 caracteres.'); end if;
  begin
    if p_id is null then
      if (select count(*) from public.shelf_categories) >= 50 then perform app_private.fail('O limite é de 50 categorias.'); end if;
      insert into public.shelf_categories(name) values (new_name) returning id into row_id;
      perform app_private.audit(actor_id, 'create', 'shelf_categories', row_id);
    else
      select name into old_name from public.shelf_categories where id = p_id for update;
      if not found then perform app_private.fail('Categoria indisponível.'); end if;
      if old_name <> new_name then
        update public.shelf_categories set name = new_name where id = p_id;
        perform app_private.audit(actor_id, 'update', 'shelf_categories', p_id);
      end if;
    end if;
  exception when unique_violation then
    perform app_private.fail('Já existe uma categoria com esse nome.');
  end;
  return jsonb_build_object('id', row_id, 'name', new_name);
end $$;

create function public.app_admin_delete_shelf_category(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := app_private.require_role(array['admin']); old_name text;
begin
  perform pg_advisory_xact_lock(hashtextextended('icarus.shelf', 0));
  select name into old_name from public.shelf_categories where id = p_id for update;
  if not found then perform app_private.fail('Categoria indisponível.'); end if;
  if exists(select 1 from public.shelf_items where category_id = p_id) then
    perform app_private.fail('Esta categoria tem itens. Mude esses itens de categoria antes de excluir.');
  end if;
  delete from public.shelf_categories where id = p_id;
  perform app_private.audit(actor_id, 'delete', 'shelf_categories', p_id, old_name);
end $$;

-- O item vem inteiro (as 14 chaves). Usos e requisitos vazios depois de aparar saem da lista; Como começar também
-- apara tabulação e quebras de linha nas pontas e troca \r\n por \n, mantendo as quebras do meio.
create function public.app_admin_save_shelf_item(p_id uuid, p_item jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor_id uuid := app_private.require_role(array['admin']);
  blank constant text := U&'\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\202F\205F\3000';
  item_keys constant text[] := array['name', 'url', 'kind', 'category_id', 'description', 'uses', 'alternative_to', 'getting_started',
    'level', 'requirements', 'cost', 'tested', 'featured', 'status'];
  new_item public.shelf_items;
  old_item public.shelf_items;
begin
  perform pg_advisory_xact_lock(hashtextextended('icarus.shelf', 0));
  perform app_private.validate_keys(p_item, item_keys);
  if not p_item ?& item_keys
    or exists(select 1 from unnest(array['name', 'url', 'kind', 'description', 'alternative_to', 'getting_started', 'level', 'cost', 'status']) k
      where jsonb_typeof(p_item->k) <> 'string')
    or exists(select 1 from unnest(array['uses', 'requirements']) k
      where jsonb_typeof(p_item->k) <> 'array' or jsonb_path_exists(p_item->k, 'strict $[*] ? (@.type() != "string")', '{}', true))
    or jsonb_typeof(p_item->'tested') <> 'boolean' or jsonb_typeof(p_item->'featured') <> 'boolean'
    or not (jsonb_typeof(p_item->'category_id') = 'null' or (jsonb_typeof(p_item->'category_id') = 'string'
      and p_item->>'category_id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'))
    or p_item->>'status' not in ('draft', 'published') then
    perform app_private.fail('Item inválido. Confira os campos.');
  end if;

  new_item.name := btrim(p_item->>'name', blank);
  new_item.url := btrim(p_item->>'url', blank);
  new_item.kind := p_item->>'kind';
  new_item.category_id := (p_item->>'category_id')::uuid;
  new_item.description := btrim(p_item->>'description', blank);
  new_item.uses := array(select t from jsonb_array_elements_text(p_item->'uses') with ordinality u(x, n), btrim(x, blank) t where t <> '' order by n);
  new_item.alternative_to := btrim(p_item->>'alternative_to', blank);
  new_item.getting_started := btrim(replace(p_item->>'getting_started', E'\r\n', E'\n'), blank || E'\t\n\r');
  new_item.level := p_item->>'level';
  new_item.requirements := array(select t from jsonb_array_elements_text(p_item->'requirements') with ordinality u(x, n), btrim(x, blank) t where t <> '' order by n);
  new_item.cost := p_item->>'cost';
  new_item.tested := (p_item->'tested')::boolean;
  new_item.featured := (p_item->'featured')::boolean;
  new_item.status := p_item->>'status';

  if char_length(new_item.name) not between 1 and 80 then perform app_private.fail('Informe o nome do item, com até 80 caracteres.'); end if;
  if char_length(new_item.url) > 500 or new_item.url !~ '^https://[^\s/?#@]+([/?#]\S*)?$' then
    perform app_private.fail('Informe o link do item, começando com https://, com até 500 caracteres.');
  end if;
  if new_item.kind not in ('app', 'skill', 'terminal', 'library', 'model', 'components', 'mcp', 'plugin', 'data', 'tool') then
    perform app_private.fail('Escolha um dos tipos.');
  end if;
  if new_item.category_id is not null and not exists(select 1 from public.shelf_categories where id = new_item.category_id) then
    perform app_private.fail('Categoria indisponível.');
  end if;
  if char_length(new_item.description) not between 1 and 200 then perform app_private.fail('Informe a descrição, com até 200 caracteres.'); end if;
  if cardinality(new_item.uses) > 3 or exists(select 1 from unnest(new_item.uses) t where char_length(t) > 120) then
    perform app_private.fail('Para que serve tem até 3 usos, com até 120 caracteres cada.');
  end if;
  if char_length(new_item.alternative_to) > 80 then perform app_private.fail('Alternativa a tem até 80 caracteres.'); end if;
  if char_length(new_item.getting_started) > 1000 then perform app_private.fail('Como começar tem até 1.000 caracteres.'); end if;
  if new_item.level not in ('easy', 'medium', 'advanced') then perform app_private.fail('Escolha o nível: Fácil, Médio ou Avançado.'); end if;
  if cardinality(new_item.requirements) > 6 or exists(select 1 from unnest(new_item.requirements) t where char_length(t) > 40) then
    perform app_private.fail('Informe até 6 requisitos, com até 40 caracteres cada.');
  end if;
  if new_item.cost not in ('free', 'freemium', 'paid') then perform app_private.fail('Escolha o custo: Grátis, Freemium ou Pago.'); end if;

  if p_id is null then
    if (select count(*) from public.shelf_items) >= 200 then perform app_private.fail('O limite é de 200 itens. Exclua um item para cadastrar outro.'); end if;
    insert into public.shelf_items(name, url, kind, category_id, description, uses, alternative_to, getting_started, level, requirements, cost,
      tested, featured, status, order_index)
    values (new_item.name, new_item.url, new_item.kind, new_item.category_id, new_item.description, new_item.uses, new_item.alternative_to,
      new_item.getting_started, new_item.level, new_item.requirements, new_item.cost, new_item.tested, new_item.featured, new_item.status,
      coalesce((select max(order_index) + 1 from public.shelf_items), 0))
    returning id into new_item.id;
    perform app_private.audit(actor_id, 'create', 'shelf_items', new_item.id);
    return jsonb_build_object('id', new_item.id);
  end if;

  select * into old_item from public.shelf_items where id = p_id for update;
  if not found then perform app_private.fail('Item indisponível.'); end if;
  if (new_item.name, new_item.url, new_item.kind, new_item.category_id, new_item.description, new_item.uses, new_item.alternative_to,
      new_item.getting_started, new_item.level, new_item.requirements, new_item.cost, new_item.tested, new_item.featured, new_item.status)
    is distinct from (old_item.name, old_item.url, old_item.kind, old_item.category_id, old_item.description, old_item.uses, old_item.alternative_to,
      old_item.getting_started, old_item.level, old_item.requirements, old_item.cost, old_item.tested, old_item.featured, old_item.status) then
    -- Link novo descarta os números do link antigo e libera a consulta na próxima visita.
    update public.shelf_items set name = new_item.name, url = new_item.url, kind = new_item.kind, category_id = new_item.category_id,
      description = new_item.description, uses = new_item.uses, alternative_to = new_item.alternative_to, getting_started = new_item.getting_started,
      level = new_item.level, requirements = new_item.requirements, cost = new_item.cost, tested = new_item.tested, featured = new_item.featured,
      status = new_item.status,
      github_stars = case when url = new_item.url then github_stars end,
      github_pushed_at = case when url = new_item.url then github_pushed_at end,
      github_checked_at = case when url = new_item.url then github_checked_at end
    where id = p_id;
    perform app_private.audit(actor_id, 'update', 'shelf_items', p_id);
  end if;
  return jsonb_build_object('id', p_id);
end $$;

create function public.app_admin_delete_shelf_item(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := app_private.require_role(array['admin']); old_name text;
begin
  perform pg_advisory_xact_lock(hashtextextended('icarus.shelf', 0));
  delete from public.shelf_items where id = p_id returning name into old_name;
  if not found then perform app_private.fail('Item indisponível.'); end if;
  perform app_private.audit(actor_id, 'delete', 'shelf_items', p_id, old_name);
end $$;

-- A lista precisa ter cada item uma vez só, sem id de fora; outra aba pode ter criado ou excluído um item.
create function public.app_admin_reorder_shelf(p_ids uuid[]) returns void language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := app_private.require_role(array['admin']);
begin
  perform pg_advisory_xact_lock(hashtextextended('icarus.shelf', 0));
  perform 1 from public.shelf_items for update;
  if p_ids is null or cardinality(p_ids) <> (select count(*) from public.shelf_items)
    or (select count(distinct id) from public.shelf_items where id = any(p_ids)) <> cardinality(p_ids) then
    perform app_private.fail('A lista de itens mudou. Recarregue a página e tente de novo.');
  end if;
  update public.shelf_items i set order_index = o.n - 1 from unnest(p_ids) with ordinality o(id, n) where i.id = o.id and i.order_index <> o.n - 1;
  if found then perform app_private.audit(actor_id, 'update', 'shelf', null, 'Ordem dos itens'); end if;
end $$;

revoke execute on function public.app_admin_shelf(), public.app_admin_save_shelf(text, text), public.app_admin_save_shelf_category(uuid, text),
  public.app_admin_delete_shelf_category(uuid), public.app_admin_save_shelf_item(uuid, jsonb), public.app_admin_delete_shelf_item(uuid),
  public.app_admin_reorder_shelf(uuid[])
  from public, anon, authenticated, service_role;
grant execute on function public.app_admin_shelf(), public.app_admin_save_shelf(text, text), public.app_admin_save_shelf_category(uuid, text),
  public.app_admin_delete_shelf_category(uuid), public.app_admin_save_shelf_item(uuid, jsonb), public.app_admin_delete_shelf_item(uuid),
  public.app_admin_reorder_shelf(uuid[])
  to authenticated;

-- Só a Edge shelf. A visita à página dispara a rodada; o limite de 30 por minuto vale para a instalação inteira. A reserva
-- grava a consulta como 23 h atrás, como o retry: outra rodada não pega o item por 1 h, e a rodada que morre antes do save
-- (Edge derrubada, banco fora do ar) não adia os itens por 24 h.
create function public.app_shelf_github_claim() returns jsonb language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  perform app_private.throttle(md5('shelf-github')::uuid, 'shelf_github', 30);
  if not app_private.module_enabled('shelf') then return '[]'::jsonb; end if;
  with picked as (
    select id from public.shelf_items
    where status = 'published' and github_repo is not null and (github_checked_at is null or github_checked_at < now() - interval '24 hours')
    order by github_checked_at nulls first, order_index, id limit 10 for update skip locked
  ), claimed as (
    update public.shelf_items i set github_checked_at = now() - interval '23 hours' from picked where i.id = picked.id returning i.id, i.github_repo, i.order_index
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'repo', github_repo) order by order_index, id), '[]'::jsonb) into result from claimed;
  return result;
end $$;

-- Só grava na linha cujo repositório ainda é o consultado: o admin pode ter trocado o link durante a rodada.
-- retry deixa a consulta vencer de novo em 1 h, sem apagar os números guardados.
create function public.app_shelf_github_save(p_results jsonb) returns integer language plpgsql security definer set search_path = '' as $$
declare r jsonb; item_id uuid; stars integer; pushed timestamptz; saved integer := 0;
begin
  if jsonb_typeof(p_results) is distinct from 'array' then perform app_private.fail('Resultado do GitHub inválido.'); end if;
  for r in select x from jsonb_array_elements(p_results) x loop
    if jsonb_typeof(r) <> 'object' then perform app_private.fail('Resultado do GitHub inválido.'); end if;
    if jsonb_typeof(r->'id') is distinct from 'string' or jsonb_typeof(r->'repo') is distinct from 'string'
      -- Entre parênteses: o IF do PL/pgSQL acaba no primeiro then fora deles.
      or (case when r ? 'retry' then r->'retry' <> 'true' or r - array['id', 'repo', 'retry'] <> '{}'
        else not r ?& array['stars', 'pushed_at'] or r - array['id', 'repo', 'stars', 'pushed_at'] <> '{}'
          or jsonb_typeof(r->'stars') not in ('number', 'null') or jsonb_typeof(r->'pushed_at') not in ('string', 'null')
          or (r->>'pushed_at') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$' end) then
      perform app_private.fail('Resultado do GitHub inválido.');
    end if;
    begin
      item_id := (r->>'id')::uuid;
      stars := (r->>'stars')::integer;
      pushed := (r->>'pushed_at')::timestamptz;
    exception when others then
      perform app_private.fail('Resultado do GitHub inválido.');
    end;
    if stars < 0 then perform app_private.fail('Resultado do GitHub inválido.'); end if;
    if r ? 'retry' then
      update public.shelf_items set github_checked_at = now() - interval '23 hours' where id = item_id and github_repo = r->>'repo';
    else
      update public.shelf_items set github_stars = stars, github_pushed_at = pushed, github_checked_at = now() where id = item_id and github_repo = r->>'repo';
      if found then saved := saved + 1; end if;
    end if;
  end loop;
  return saved;
end $$;

revoke execute on function public.app_shelf_github_claim(), public.app_shelf_github_save(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.app_shelf_github_claim(), public.app_shelf_github_save(jsonb) to service_role;

-- Recriada a partir de 202611300001_access_screen.sql. Acrescenta shelf_name, nulo com a Prateleira desligada.
create or replace function public.app_public_context(p_plan text default null) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('modules',app_private.modules_json(),'name',(select name from app_private.installation_brand where singleton),'logo_light',(select logo_light from app_private.installation_brand where singleton),'logo_dark',(select logo_dark from app_private.installation_brand where singleton),'icon',(select icon from app_private.installation_brand where singleton),'logo_light_ratio',(select logo_light_ratio from app_private.installation_brand where singleton),'logo_dark_ratio',(select logo_dark_ratio from app_private.installation_brand where singleton),'brand_color',(select brand_color from app_private.installation_brand where singleton),'portal_enabled',app_private.portal_open(),'access_screen',app_private.access_screen_json(),'shelf_name',case when app_private.module_enabled('shelf') then (select shelf_name from app_private.installation_brand where singleton) end,'legal_ready',(select count(distinct kind)=2 from public.legal_versions where published and not demo),'registration_enabled',(select count(distinct kind)=2 from public.legal_versions where published and not demo),
 'legal_versions',coalesce((select jsonb_agg(jsonb_build_object('id',id,'kind',kind,'version',version,'title',title,'body',body,'demo',demo)) from public.legal_versions where published),'[]'::jsonb),'plans',coalesce((select jsonb_agg(to_jsonb(p)-'created_at') from public.plans p where active and (listed or id::text=p_plan or slug=p_plan)),'[]'::jsonb),'onboarding_questions',coalesce((select jsonb_agg(to_jsonb(q) order by order_index,id) from public.onboarding_questions q where active),'[]'::jsonb))
$$;
revoke execute on function public.app_public_context(text) from public, anon, authenticated, service_role;
grant execute on function public.app_public_context(text) to anon, authenticated;
comment on function public.app_public_context(text) is 'anon-ok: configuração pública, marca e versões legais, sem segredos';

-- Recriada a partir de 202611290007_portal_settings.sql. settings acrescenta shelf_name, também com o módulo desligado.
create or replace function public.app_bootstrap() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=app_private.actor(true);oid uuid;begin
 for oid in select o.id from public.orders o join auth.users a on a.id=u and a.email_confirmed_at is not null and lower(a.email)=lower(o.buyer_data->>'email') where o.status='paid' and o.finalized_at is null and (o.user_id is null or o.user_id=u) loop perform app_private.finalize_order(oid,u);end loop;
 return jsonb_build_object('profile',app_private.profile_json(u),'plans',coalesce((select jsonb_agg(to_jsonb(p)-'created_at') from public.plans p where active and (listed or app_private.is_staff(u,array['admin','instructor','moderator']))),'[]'::jsonb),'settings',jsonb_build_object('modules',app_private.modules_json(),'name',(select name from app_private.installation_brand where singleton),'name_revision',(select revision from app_private.installation_brand where singleton),'logo_light',(select logo_light from app_private.installation_brand where singleton),'logo_dark',(select logo_dark from app_private.installation_brand where singleton),'icon',(select icon from app_private.installation_brand where singleton),'logo_light_ratio',(select logo_light_ratio from app_private.installation_brand where singleton),'logo_dark_ratio',(select logo_dark_ratio from app_private.installation_brand where singleton),'brand_color',(select brand_color from app_private.installation_brand where singleton),'portal_enabled',app_private.portal_open(),'portal_title',(select portal_title from app_private.installation_brand where singleton),'portal_subtitle',(select portal_subtitle from app_private.installation_brand where singleton),'shelf_name',(select shelf_name from app_private.installation_brand where singleton),'terms_url','/termos','privacy_url','/privacidade','onboarding',(select to_jsonb(o)-'singleton' from public.onboarding o limit 1),'onboarding_questions',coalesce((select jsonb_agg(to_jsonb(q) order by order_index,id) from public.onboarding_questions q where active),'[]'::jsonb),'capabilities',jsonb_build_object('checkout',false,'bunny',false)),
 'orders',coalesce((select jsonb_agg(jsonb_build_object('id',id,'plan_id',plan_id,'status',status,'amount_cents',amount_cents,'created_at',created_at,'checkout_url',checkout_url) order by created_at desc) from public.orders where user_id=u),'[]'::jsonb));
end $$;
revoke execute on function public.app_bootstrap() from public, anon, authenticated, service_role;
grant execute on function public.app_bootstrap() to authenticated;

-- Recriada a partir de 202611290008_portal_public.sql. Acrescenta shelf, verdadeiro com a Prateleira ligada.
create or replace function public.app_portal_sitemap() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not app_private.portal_open() then perform app_private.fail('Portal indisponível.');end if;
 return jsonb_build_object('courses',coalesce((select jsonb_agg(jsonb_build_object('slug',c.slug,'previews',coalesce((
   select jsonb_agg(jsonb_build_object('module_slug',m.slug,'id',l.id) order by m.order_index,m.id,s.order_index,s.id,l.order_index,l.id)
   from public.modules m join public.sections s on s.module_id=m.id join public.lessons l on l.section_id=s.id
   where m.course_id=c.id and app_private.portal_preview(l.id)),'[]'::jsonb)) order by c.created_at desc,c.id)
  from public.courses c where app_private.portal_course(c.id)),'[]'::jsonb),'shelf',app_private.module_enabled('shelf'));
end $$;
revoke execute on function public.app_portal_sitemap() from public, anon, authenticated, service_role;
grant execute on function public.app_portal_sitemap() to anon, authenticated;
comment on function public.app_portal_sitemap() is 'anon-ok: endereços públicos do portal para o sitemap';

-- Recriada a partir de 202611300001_access_screen.sql. Acrescenta os rótulos da Prateleira, o nome do item ou da
-- categoria em target_name e o endereço do item no painel.
create or replace function public.app_admin_audit(p_query text default '',p_page integer default 1)
returns jsonb language plpgsql security definer set search_path='' as $$
declare admin_id uuid:=app_private.require_role(array['admin']); term text:=btrim(p_query); result jsonb;
begin
 if p_page is null or p_page not between 1 and 100000 or p_query is null or length(p_query)>200 then
  perform app_private.fail('Busca inválida.');
 end if;
 with source_events as (
  (select id,created_at,actor_id,target_id,target_type,reason,action
   from public.audit_events where term=''
   order by created_at desc,id limit 20 offset (p_page-1)*20)
  union all
  select id,created_at,actor_id,target_id,target_type,reason,action
  from public.audit_events where term<>''
 ), described as (
  select e.id,e.created_at,e.actor_id,a.full_name actor_name,e.target_id,e.target_type,e.reason,
   case e.action
    when 'export:csv' then 'Exportação CSV'
    when 'create' then 'Criação' when 'update' then 'Edição' when 'archive' then 'Arquivamento'
    when 'restore' then 'Restauração' when 'save' then 'Salvamento' when 'remove' then 'Remoção'
    when 'delete' then 'Exclusão definitiva' when 'unlink' then 'Material desvinculado da aula'
    when 'enable' then 'Ativação' when 'disable' then 'Desativação' when 'resubmit' then 'Reenvio para revisão'
    when 'member-change' then 'Alteração de acesso' when 'password-setup-complete' then 'Definição de senha'
    when 'moderate:approve' then 'Aprovação' when 'moderate:approved' then 'Aprovação'
    when 'moderate:reject' then 'Rejeição' when 'moderate:rejected' then 'Rejeição'
    when 'moderate:hide' then 'Ocultação' when 'moderate:remove' then 'Remoção pela moderação'
    when 'moderate:resolved' then 'Denúncia tratada' when 'moderate:dismissed' then 'Denúncia improcedente'
    when 'reply:open' then 'Resposta a chamado aberto' when 'reply:in_progress' then 'Resposta em atendimento'
    when 'reply:waiting_member' then 'Resposta aguardando o membro' when 'reply:resolved' then 'Chamado resolvido'
    when 'reply:closed' then 'Chamado encerrado' when 'reply:pending' then 'Resposta a chamado pendente'
    when 'privacy:processing' then 'Solicitação em análise' when 'privacy:completed' then 'Solicitação concluída'
    when 'privacy:rejected' then 'Solicitação recusada' when 'feedback.status' then 'Alteração da situação do feedback'
    when 'catalog_launch_create' then 'Criação de lançamento'
    when 'payment:paid' then 'Pagamento confirmado' when 'payment:refunded' then 'Pagamento estornado'
    when 'payment:chargeback' then 'Pagamento contestado' when 'payment:expired' then 'Pagamento expirado'
    when 'payment:cancelled' then 'Pagamento cancelado'
    when 'feature' then 'Marcação de depoimento' when 'unfeature' then 'Remoção de depoimento'
    else case split_part(e.action,':',1)
     when 'payment' then 'Evento de pagamento' when 'invite' then 'Evento de convite' when 'reply' then 'Resposta a chamado'
     else case when e.action like 'catalog_launch_%' then 'Alteração de lançamento' else 'Ação registrada' end
    end
   end action_label,
   case e.target_type
    when 'member_csv' then 'Membros' when 'order_csv' then 'Pedidos'
    when 'profiles' then 'Membro' when 'plans' then 'Plano' when 'orders' then 'Pedido'
    when 'courses' then 'Curso' when 'modules' then 'Módulo' when 'sections' then 'Seção' when 'lessons' then 'Aula'
    when 'course_signature' then 'Assinatura do curso' when 'lesson_presentation' then 'Apresentação da aula'
    when 'material_folders' then 'Pasta de materiais' when 'materials' then 'Material'
    when 'spaces' then 'Espaço da comunidade' when 'post' then 'Publicação' when 'posts' then 'Publicação'
    when 'reply' then 'Resposta' when 'report' then 'Denúncia' when 'tickets' then 'Chamado'
    when 'lesson_comment' then 'Comentário de aula' when 'live_events' then 'Encontro'
    when 'podcast_episodes' then 'Episódio' when 'feedback' then 'Feedback' when 'privacy_request' then 'Solicitação de privacidade'
    when 'legal_versions' then 'Documento legal' when 'onboarding' then 'Onboarding'
    when 'onboarding_questions' then 'Pergunta do onboarding' when 'installation_brand' then 'Marca da instalação' when 'portal' then 'Portal público'
    when 'access_screen' then 'Tela de acesso'
    when 'shelf' then 'Prateleira' when 'shelf_items' then 'Item da Prateleira' when 'shelf_categories' then 'Categoria da Prateleira'
    when 'catalog_launch' then 'Lançamento' when 'ratings' then 'Avaliação'
    when 'module_community' then 'Módulo Comunidade' when 'module_materials' then 'Módulo Materiais'
    when 'module_podcasts' then 'Módulo Podcasts' when 'module_ranking' then 'Módulo Ranking'
    when 'module_live_events' then 'Módulo Encontros' when 'module_support' then 'Módulo Suporte'
    when 'module_help' then 'Módulo Central de ajuda' when 'module_feedback' then 'Módulo Feedback'
    when 'module_shelf' then 'Módulo Prateleira'
    else 'Registro administrativo'
   end target_label,
   coalesce(nullif(member.full_name,''),plan.name,course.title,module.title,section.title,lesson.title,
    folder.name,material.name,space.name,post.title,reply_post.title,ticket.subject,meeting.title,episode.title,
    legal.title,question.label,left(comment.body,100),left(feedback.body,100),launch.title,left(nullif(rating.comment,''),100),
    shelf_item.name,shelf_category.name) target_name,
   coalesce(case when member.id is not null then '/admin/membros/'||member.id end,
    case when course.id is not null then '/admin/cursos/'||course.id end,
    case when module.id is not null then '/admin/cursos/'||module.course_id||'?aba=estrutura' end,
    case when post.id is not null then '/admin/comunidade/'||post.id end,
    case when reply_post.id is not null then '/admin/comunidade/'||reply_post.id end,
    case when ticket.id is not null then '/admin/suporte/'||ticket.id end,
    case when meeting.id is not null then '/admin/encontros' end,
    case when episode.id is not null then '/admin/podcasts/'||episode.id end,
    case when e.target_type='orders' then '/admin/pedidos/'||e.target_id end,
    case when rating.id is not null then '/admin/avaliacoes' end,
    case when shelf_item.id is not null then '/admin/prateleira/'||shelf_item.id end
   ) target_path
  from source_events e
  left join public.profiles a on a.id=e.actor_id
  left join public.profiles member on e.target_type='profiles' and member.id=e.target_id
  left join public.plans plan on e.target_type='plans' and plan.id=e.target_id
  left join public.courses course on e.target_type in ('courses','course_signature') and course.id=e.target_id
  left join public.modules module on e.target_type='modules' and module.id=e.target_id
  left join public.sections section on e.target_type='sections' and section.id=e.target_id
  left join public.lessons lesson on e.target_type in ('lessons','lesson_presentation') and lesson.id=e.target_id
  left join public.material_folders folder on e.target_type='material_folders' and folder.id=e.target_id
  left join public.materials material on e.target_type='materials' and material.id=e.target_id
  left join public.spaces space on e.target_type='spaces' and space.id=e.target_id
  left join public.posts post on e.target_type in ('post','posts') and post.id=e.target_id
  left join public.reports report on e.target_type='report' and report.id=e.target_id
  left join public.replies reply on reply.id=case e.target_type when 'reply' then e.target_id when 'report' then report.reply_id end
  left join public.posts reply_post on reply_post.id=coalesce(reply.post_id,report.post_id)
  left join public.tickets ticket on e.target_type='tickets' and ticket.id=e.target_id
  left join public.live_events meeting on e.target_type='live_events' and meeting.id=e.target_id
  left join public.podcast_episodes episode on e.target_type='podcast_episodes' and episode.id=e.target_id
  left join public.legal_versions legal on e.target_type='legal_versions' and legal.id=e.target_id
  left join public.onboarding_questions question on e.target_type='onboarding_questions' and question.id=e.target_id
  left join public.lesson_comments comment on e.target_type='lesson_comment' and comment.id=e.target_id
  left join public.feedbacks feedback on e.target_type='feedback' and feedback.id=e.target_id
  left join app_private.catalog_launches launch on launch.id=e.target_id and e.action like 'catalog_launch_%'
  left join public.ratings rating on e.target_type='ratings' and rating.id=e.target_id
  left join public.shelf_items shelf_item on e.target_type='shelf_items' and shelf_item.id=e.target_id
  left join public.shelf_categories shelf_category on e.target_type='shelf_categories' and shelf_category.id=e.target_id
 ), filtered as (
  select * from described where term='' or strpos(lower(concat_ws(' ',actor_name,action_label,target_name,target_label,reason,target_id,actor_id)),lower(term))>0
 ), rows as (
  select * from filtered order by created_at desc,id limit 20 offset (case when term='' then 0 else (p_page-1)*20 end)
 )
 select jsonb_build_object('items',coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc,r.id) from rows r),'[]'::jsonb),
  'total',case when term='' then (select count(*) from public.audit_events) else (select count(*) from filtered) end,'page',p_page,'page_size',20) into result;
 return result;
end $$;
revoke execute on function public.app_admin_audit(text,integer) from public, anon, authenticated, service_role;
grant execute on function public.app_admin_audit(text,integer) to authenticated;

notify pgrst, 'reload schema';

commit;
