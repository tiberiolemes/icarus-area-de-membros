\set ON_ERROR_STOP on
begin;

create temporary table shelf_checks(name text primary key);
grant insert on shelf_checks to anon, authenticated, service_role;
create function pg_temp.ok(condition boolean, label text) returns void language plpgsql as $$
begin
 if condition is distinct from true then raise exception 'FAIL: %', label; end if;
 insert into shelf_checks values(label);
end $$;
-- Recusa com a frase exata; sem recusa, a mensagem fica nula e a verificação falha.
create function pg_temp.refused(statement text, expected text, label text) returns void language plpgsql as $$
declare got text;
begin
 begin execute statement;
 exception when sqlstate 'P0001' or insufficient_privilege then get stacked diagnostics got = message_text;
 end;
 perform pg_temp.ok(got = expected, label || ' (' || coalesce(got, 'sem recusa') || ')');
end $$;
create function pg_temp.denied(statement text, code text, label text) returns void language plpgsql as $$
begin
 begin execute statement;
 exception when others then perform pg_temp.ok(sqlstate = code, label || ' (' || sqlstate || ')'); return;
 end;
 raise exception 'Operação permitida: %', label;
end $$;
create function pg_temp.keys(item jsonb) returns text[] language sql immutable as $$
 select coalesce(array_agg(k order by k), '{}') from jsonb_object_keys(item) k
$$;

create temporary table actors as
select role, gen_random_uuid() as actor_id, gen_random_uuid() as session_id
from unnest(array['admin', 'member', 'instructor']) as role;
grant select on actors to anon, authenticated, service_role;
insert into auth.users(id, email, email_confirmed_at, aud, role, raw_app_meta_data, raw_user_meta_data)
select actor_id, actor_id || '@example.test', now(), 'authenticated', 'authenticated', '{"icarus_server_created":true}', jsonb_build_object('full_name', 'DEMONSTRAÇÃO ' || role) from actors;
update public.profiles p set role = a.role, onboarding_complete = true from actors a where p.id = a.actor_id;
insert into auth.sessions(id, user_id, created_at, updated_at, aal) select session_id, actor_id, now(), now(), 'aal2' from actors;
insert into public.app_sessions(id, user_id, expires_at) select session_id, actor_id, now() + interval '1 hour' from actors;
insert into auth.mfa_factors(id, user_id, friendly_name, factor_type, status, created_at, updated_at)
select gen_random_uuid(), actor_id, 'Demonstração', 'totp', 'verified', now(), now() from actors where role = 'admin';
create function pg_temp.id(actor_role text) returns uuid language sql as $$ select actor_id from actors where role = actor_role $$;
create function pg_temp.login(actor_role text) returns void language sql as $$
 select set_config('request.jwt.claims', jsonb_build_object('sub', actor_id, 'session_id', session_id, 'aal', 'aal2', 'role', 'authenticated')::text, true)
 from actors where role = actor_role
$$;
-- Ids criados pelo teste, para as funções lerem com o papel da API.
create temporary table refs(key text primary key, id uuid);
grant select on refs to anon, authenticated, service_role;
create function pg_temp.ref(p_key text) returns uuid language sql as $$ select id from refs where key = p_key $$;
-- Item completo do desenho, com as mudanças de cada caso por cima.
create function pg_temp.item(patch jsonb default '{}') returns jsonb language sql as $$
 select jsonb_build_object('name', '  Organizador  ', 'url', 'https://github.com/dono/organizador.git', 'kind', 'tool', 'category_id', pg_temp.ref('automacao'),
  'description', 'Organiza tarefas', 'uses', jsonb_build_array(' Listar ', '', 'Lembrar'), 'alternative_to', 'Planilhas',
  'getting_started', E'npm i -g organizador\r\norganizador hoje\n', 'level', 'easy', 'requirements', jsonb_build_array('Node 20', ' '),
  'cost', 'free', 'tested', true, 'featured', true, 'status', 'published') || patch
$$;
create function pg_temp.save_sql(patch jsonb) returns text language sql as $$
 select format('select public.app_admin_save_shelf_item(null, %L)', pg_temp.item(patch))
$$;
create function pg_temp.audits(p_type text) returns bigint language sql as $$ select count(*) from public.audit_events where target_type = p_type $$;

-- Padrões: a Prateleira nasce desligada e os outros oito módulos ficam como estavam.
select pg_temp.ok(not app_private.module_enabled('shelf'), 'Prateleira desligada por padrão');
select pg_temp.ok(app_private.modules_json() - 'shelf' = '{"community":true,"materials":true,"podcasts":true,"ranking":true,"live_events":true,"support":true,"help":true,"feedback":true}',
 'os outros oito módulos como estavam');
select pg_temp.ok((select shelf_name = 'Prateleira' and shelf_intro = '' from app_private.installation_brand where singleton), 'nome Prateleira e frase vazia por padrão');
select pg_temp.denied($q$update app_private.installation_brand set shelf_name = ''$q$, '23514', 'nome vazio recusado na tabela');
select pg_temp.denied($q$insert into public.shelf_items(name, url, kind, description) values ('X', 'http://exemplo.com', 'tool', 'X')$q$, '23514', 'link sem https recusado na tabela');
set local role anon;
select pg_temp.ok(public.app_public_context()->'modules'->>'shelf' = 'false', 'contexto público com a Prateleira desligada');
select pg_temp.ok(public.app_public_context()->'shelf_name' = 'null', 'contexto público sem o nome com o módulo desligado');
reset role;
set local role authenticated;
select pg_temp.login('admin');
select pg_temp.ok(public.app_bootstrap()->'settings'->>'shelf_name' = 'Prateleira', 'bootstrap do admin com o nome mesmo desligado');
reset role;

-- Privilégios.
select pg_temp.ok(not has_table_privilege(r, t, 'SELECT,INSERT,UPDATE,DELETE'), 'tabela ' || t || ' fechada para ' || r)
from unnest(array['anon', 'authenticated', 'service_role']) r, unnest(array['public.shelf_categories', 'public.shelf_items']) t;
select pg_temp.ok((select bool_and(relrowsecurity) from pg_class where oid in ('public.shelf_categories'::regclass, 'public.shelf_items'::regclass)), 'RLS ligada nas duas tabelas');
create temporary table shelf_functions(name text primary key, member boolean, visitor boolean, admin boolean, service boolean);
insert into shelf_functions values
 ('public.app_shelf()', true, false, false, false),
 ('public.app_portal_shelf()', true, true, false, false),
 ('public.app_admin_shelf()', false, false, true, false),
 ('public.app_admin_save_shelf(text,text)', false, false, true, false),
 ('public.app_admin_save_shelf_category(uuid,text)', false, false, true, false),
 ('public.app_admin_delete_shelf_category(uuid)', false, false, true, false),
 ('public.app_admin_save_shelf_item(uuid,jsonb)', false, false, true, false),
 ('public.app_admin_delete_shelf_item(uuid)', false, false, true, false),
 ('public.app_admin_reorder_shelf(uuid[])', false, false, true, false),
 ('public.app_shelf_github_claim()', false, false, false, true),
 ('public.app_shelf_github_save(jsonb)', false, false, false, true);
select pg_temp.ok(not exists(select 1 from shelf_functions where has_function_privilege('anon', name::regprocedure, 'execute') <> visitor),
 'anon executa só app_portal_shelf entre as novas');
select pg_temp.ok(not exists(select 1 from shelf_functions where has_function_privilege('authenticated', name::regprocedure, 'execute') <> (member or admin)),
 'authenticated executa app_shelf, app_portal_shelf e as sete de admin, nenhuma de serviço');
select pg_temp.ok(not exists(select 1 from shelf_functions where has_function_privilege('service_role', name::regprocedure, 'execute') <> service),
 'service_role executa só as duas de serviço');
select pg_temp.ok(not exists(select 1 from shelf_functions where has_function_privilege('public', name::regprocedure, 'execute')), 'nenhuma nova herdada de public');
select pg_temp.ok(not exists(select 1 from pg_proc where oid in (select name::regprocedure from shelf_functions) and not (prosecdef and proconfig = array['search_path=""'])),
 'novas são security definer com search_path vazio');
select pg_temp.ok(not has_function_privilege(r, 'app_private.shelf_json(boolean)', 'execute'), 'shelf_json fechado para ' || r)
from unnest(array['public', 'anon', 'authenticated', 'service_role']) r;
select pg_temp.ok(obj_description('public.app_portal_shelf()'::regprocedure, 'pg_proc') like 'anon-ok: %', 'app_portal_shelf com anon-ok');
select pg_temp.ok(has_function_privilege('anon', 'public.app_public_context(text)', 'execute') and has_function_privilege('anon', 'public.app_portal_sitemap()', 'execute')
 and not has_function_privilege('anon', 'public.app_bootstrap()', 'execute') and has_function_privilege('authenticated', 'public.app_bootstrap()', 'execute')
 and not has_function_privilege('anon', 'public.app_admin_audit(text,integer)', 'execute') and has_function_privilege('authenticated', 'public.app_admin_audit(text,integer)', 'execute')
 and obj_description('public.app_public_context(text)'::regprocedure, 'pg_proc') like 'anon-ok: %'
 and obj_description('public.app_portal_sitemap()'::regprocedure, 'pg_proc') like 'anon-ok: %', 'funções recriadas com os mesmos grants e comentários');

-- Nome e frase.
-- A trava das gravações de admin: chave bigint, que o pg_locks guarda em classid (32 bits altos) e objid (32 bits baixos).
create function pg_temp.shelf_locked() returns boolean language sql as $$
 select exists(select 1 from pg_locks where locktype = 'advisory' and pid = pg_backend_pid() and granted and objsubid = 1
  and classid = ((hashtextextended('icarus.shelf', 0) >> 32) & 4294967295)::oid and objid = (hashtextextended('icarus.shelf', 0) & 4294967295)::oid)
$$;
select pg_temp.ok(not pg_temp.shelf_locked(), 'sem a trava da Prateleira antes da primeira gravação');
select pg_temp.audits('shelf') as shelf_audits \gset
set local role authenticated;
select pg_temp.login('admin');
select pg_temp.ok(public.app_admin_save_shelf('  Ferramentas  ', ' Indicações da equipe ') = '{"name":"Ferramentas","intro":"Indicações da equipe"}', 'nome e frase aparados');
reset role;
select pg_temp.ok(pg_temp.shelf_locked(), 'gravação de admin segura a trava da Prateleira até o fim da transação');
select pg_temp.ok(pg_temp.audits('shelf') = :shelf_audits + 1, 'nome e frase auditados uma vez');
set local role authenticated;
select pg_temp.ok(public.app_admin_save_shelf('Ferramentas', 'Indicações da equipe') = '{"name":"Ferramentas","intro":"Indicações da equipe"}', 'repetir devolve o mesmo');
select pg_temp.refused($q$select public.app_admin_save_shelf('', '')$q$, 'Informe o nome da página, com até 40 caracteres.', 'nome vazio recusa');
select pg_temp.refused(format('select public.app_admin_save_shelf(%L, %L)', repeat('á', 41), ''), 'Informe o nome da página, com até 40 caracteres.', 'nome com 41 recusa');
select pg_temp.refused(format('select public.app_admin_save_shelf(%L, %L)', 'Ferramentas', repeat('a', 201)), 'A frase de apresentação tem até 200 caracteres.', 'frase com 201 recusa');
reset role;
select pg_temp.ok(pg_temp.audits('shelf') = :shelf_audits + 1 and (select shelf_name = 'Ferramentas' from app_private.installation_brand where singleton), 'repetir e recusar não auditam nem mudam');

-- Categorias.
set local role authenticated;
select pg_temp.login('admin');
select public.app_admin_save_shelf_category(null, 'Automação')->>'id' as automacao \gset
select public.app_admin_save_shelf_category(null, ' Escrita ') as escrita \gset
select pg_temp.ok((:'escrita'::jsonb)->>'name' = 'Escrita' and pg_temp.keys(:'escrita') = array['id', 'name'], 'categoria criada com o nome aparado');
select pg_temp.refused($q$select public.app_admin_save_shelf_category(null, 'automação')$q$, 'Já existe uma categoria com esse nome.', 'categoria repetida sem diferenciar maiúsculas');
select pg_temp.ok(public.app_admin_save_shelf_category((:'escrita'::jsonb->>'id')::uuid, 'Texto') = jsonb_build_object('id', :'escrita'::jsonb->>'id', 'name', 'Texto'), 'categoria renomeada');
select pg_temp.refused(format('select public.app_admin_save_shelf_category(%L, %L)', :'automacao', 'Texto'), 'Já existe uma categoria com esse nome.', 'renomear para nome existente recusa');
select pg_temp.refused(format('select public.app_admin_save_shelf_category(%L, %L)', gen_random_uuid(), 'Outra'), 'Categoria indisponível.', 'renomear categoria inexistente recusa');
select pg_temp.refused($q$select public.app_admin_save_shelf_category(null, ' ')$q$, 'Informe o nome da categoria, com até 40 caracteres.', 'categoria vazia recusa');
select pg_temp.refused(format('select public.app_admin_save_shelf_category(null, %L)', repeat('a', 41)), 'Informe o nome da categoria, com até 40 caracteres.', 'categoria com 41 recusa');
reset role;
insert into refs values ('automacao', :'automacao'), ('texto', (:'escrita'::jsonb->>'id')::uuid);
select pg_temp.ok(pg_temp.audits('shelf_categories') = 3 and exists(select 1 from public.audit_events where target_type = 'shelf_categories' and action = 'update' and target_id = pg_temp.ref('texto')),
 'duas criações e a renomeação auditadas');
insert into public.shelf_categories(name) select 'Lote ' || n from generate_series(1, 48) n;
set local role authenticated;
select pg_temp.refused($q$select public.app_admin_save_shelf_category(null, 'Mais uma')$q$, 'O limite é de 50 categorias.', 'a 51ª categoria recusa');
reset role;
delete from public.shelf_categories where name like 'Lote %';

-- Item completo.
set local role authenticated;
select pg_temp.login('admin');
select public.app_admin_save_shelf_item(null, pg_temp.item()) as saved \gset
reset role;
select pg_temp.ok(pg_temp.keys(:'saved') = array['id'], 'salvar devolve só o id');
insert into refs values ('organizador', (:'saved'::jsonb->>'id')::uuid);
select pg_temp.ok((select name = 'Organizador' and uses = '{Listar,Lembrar}' and requirements = '{"Node 20"}' and getting_started = E'npm i -g organizador\norganizador hoje'
 and github_repo = 'dono/organizador' and order_index = 0 and category_id = pg_temp.ref('automacao') and alternative_to = 'Planilhas' and tested and featured and status = 'published'
 from public.shelf_items where id = pg_temp.ref('organizador')), 'item gravado aparado, sem usos e requisitos vazios, com o repositório');
select pg_temp.ok(exists(select 1 from public.audit_events where target_type = 'shelf_items' and action = 'create' and target_id = pg_temp.ref('organizador')), 'criação auditada');
set local role authenticated;
select (public.app_admin_save_shelf_item(null, pg_temp.item(jsonb_build_object('name', 'Editor', 'url', 'https://exemplo.com.br/editor', 'kind', 'app', 'category_id', null,
 'uses', '[]'::jsonb, 'alternative_to', '', 'getting_started', '', 'requirements', '[]'::jsonb, 'cost', 'freemium', 'level', 'medium', 'tested', false, 'featured', false)))->>'id') as editor \gset
select (public.app_admin_save_shelf_item(null, pg_temp.item(jsonb_build_object('name', 'Rascunho secreto', 'url', 'https://github.com/dono/rascunho',
 'category_id', pg_temp.ref('texto'), 'status', 'draft')))->>'id') as rascunho \gset
reset role;
insert into refs values ('editor', :'editor'), ('rascunho', :'rascunho');
select pg_temp.ok((select order_index = 1 and github_repo is null and category_id is null from public.shelf_items where id = pg_temp.ref('editor'))
 and (select order_index = 2 from public.shelf_items where id = pg_temp.ref('rascunho')), 'os seguintes entram no fim');

-- Repositório do GitHub tirado do link.
with probe as (
 insert into public.shelf_items(name, url, kind, description)
 select 'Sonda', u, 'tool', 'Sonda' from unnest(array['https://github.com/dono/repo/tree/main', 'https://www.github.com/dono/repo?tab=readme',
  'https://github.com/dono', 'https://github.com/dono/.git', 'https://exemplo.com.br/dono/repo']) u
 returning url, github_repo
)
select pg_temp.ok((select jsonb_object_agg(url, github_repo) from probe) = jsonb_build_object('https://github.com/dono/repo/tree/main', 'dono/repo',
 'https://www.github.com/dono/repo?tab=readme', 'dono/repo', 'https://github.com/dono', null, 'https://github.com/dono/.git', null, 'https://exemplo.com.br/dono/repo', null),
 'repositório só de link do GitHub com dono e nome');
delete from public.shelf_items where name = 'Sonda';

-- Recusas de cada campo, na ordem das chaves.
set local role authenticated;
select pg_temp.login('admin');
select pg_temp.refused(pg_temp.save_sql(p), m, l) from (values
 ('{"name":" "}'::jsonb, 'Informe o nome do item, com até 80 caracteres.', 'nome vazio'),
 (jsonb_build_object('name', repeat('a', 81)), 'Informe o nome do item, com até 80 caracteres.', 'nome com 81'),
 ('{"url":"http://exemplo.com"}', 'Informe o link do item, começando com https://, com até 500 caracteres.', 'link sem https'),
 ('{"url":"javascript:alert(1)"}', 'Informe o link do item, começando com https://, com até 500 caracteres.', 'link javascript'),
 (jsonb_build_object('url', 'https://exemplo.com/' || repeat('a', 481)), 'Informe o link do item, começando com https://, com até 500 caracteres.', 'link com 501'),
 ('{"kind":"app2"}', 'Escolha um dos tipos.', 'tipo fora da lista'),
 (jsonb_build_object('category_id', gen_random_uuid()), 'Categoria indisponível.', 'categoria inexistente'),
 ('{"description":""}', 'Informe a descrição, com até 200 caracteres.', 'descrição vazia'),
 ('{"uses":["a","b","c","d"]}', 'Para que serve tem até 3 usos, com até 120 caracteres cada.', 'quatro usos'),
 (jsonb_build_object('uses', jsonb_build_array(repeat('a', 121))), 'Para que serve tem até 3 usos, com até 120 caracteres cada.', 'uso com 121'),
 (jsonb_build_object('alternative_to', repeat('a', 81)), 'Alternativa a tem até 80 caracteres.', 'alternativa com 81'),
 (jsonb_build_object('getting_started', repeat('a', 1001)), 'Como começar tem até 1.000 caracteres.', 'como começar com 1.001'),
 ('{"level":"facil"}', 'Escolha o nível: Fácil, Médio ou Avançado.', 'nível fora da lista'),
 ('{"requirements":["a","b","c","d","e","f","g"]}', 'Informe até 6 requisitos, com até 40 caracteres cada.', 'sete requisitos'),
 (jsonb_build_object('requirements', jsonb_build_array(repeat('a', 41))), 'Informe até 6 requisitos, com até 40 caracteres cada.', 'requisito com 41'),
 ('{"cost":"gratis"}', 'Escolha o custo: Grátis, Freemium ou Pago.', 'custo fora da lista'),
 ('{"extra":true}', 'Campos não permitidos.', 'chave extra'),
 ('{"tested":"sim"}', 'Item inválido. Confira os campos.', 'testado que não é booleano'),
 ('{"status":"archived"}', 'Item inválido. Confira os campos.', 'estado fora da lista'),
 ('{"uses":"Listar"}', 'Item inválido. Confira os campos.', 'usos que não são lista'),
 ('{"requirements":[1]}', 'Item inválido. Confira os campos.', 'requisito que não é texto'),
 ('{"uses":[["Listar"]]}', 'Item inválido. Confira os campos.', 'uso dentro de outra lista'),
 ('{"category_id":"abc"}', 'Item inválido. Confira os campos.', 'categoria que não é UUID'),
 ('{"name":1}', 'Item inválido. Confira os campos.', 'nome que não é texto')
) v(p, m, l);
select pg_temp.refused(format('select public.app_admin_save_shelf_item(null, %L)', pg_temp.item() - 'cost'), 'Item inválido. Confira os campos.', 'sem a chave cost');
select pg_temp.refused($q$select public.app_admin_save_shelf_item(null, '[]')$q$, 'Campos não permitidos.', 'item que não é objeto');
select pg_temp.refused(format('select public.app_admin_save_shelf_item(%L, %L)', gen_random_uuid(), pg_temp.item()), 'Item indisponível.', 'editar item inexistente');
reset role;
select pg_temp.ok((select count(*) from public.shelf_items) = 3, 'recusas não gravam nada');
insert into public.shelf_items(name, url, kind, description, order_index) select 'Lote ' || n, 'https://exemplo.com/' || n, 'tool', 'Lote', 100 + n from generate_series(1, 197) n;
set local role authenticated;
select pg_temp.refused(pg_temp.save_sql('{}'), 'O limite é de 200 itens. Exclua um item para cadastrar outro.', 'o 201º item recusa');
reset role;
delete from public.shelf_items where name like 'Lote %';

-- Visitante.
update app_private.installation_modules set enabled = true where key = 'shelf';
set local role anon;
select pg_temp.refused('select public.app_portal_shelf()', 'Portal indisponível.', 'portal desligado recusa o visitante');
reset role;
update app_private.installation_modules set enabled = false where key = 'shelf';
update app_private.installation_brand set portal_enabled = true where singleton;
set local role anon;
select pg_temp.refused('select public.app_portal_shelf()', 'Prateleira indisponível.', 'módulo desligado recusa o visitante');
reset role;
update app_private.installation_modules set enabled = true where key = 'shelf';
set local role anon;
select public.app_portal_shelf() as dto \gset
reset role;
select pg_temp.ok(pg_temp.keys(:'dto') = array['categories', 'github_due', 'intro', 'items', 'name'], 'Prateleira com as chaves do topo');
select pg_temp.ok((:'dto'::jsonb)->>'name' = 'Ferramentas' and (:'dto'::jsonb)->>'intro' = 'Indicações da equipe', 'nome e frase no DTO');
select pg_temp.ok(not exists(select 1 from jsonb_array_elements(:'dto'::jsonb->'items') x where pg_temp.keys(x) <> array['alternative_to', 'category_id', 'cost', 'description',
 'featured', 'getting_started', 'github', 'id', 'kind', 'level', 'name', 'preview_path', 'requirements', 'tested', 'url', 'uses']), 'item com as chaves previstas');
select pg_temp.ok(array(select x->>'id' from jsonb_array_elements(:'dto'::jsonb->'items') x) = array[pg_temp.ref('organizador')::text, pg_temp.ref('editor')::text],
 'só os publicados, na ordem');
select pg_temp.ok(pg_temp.keys((:'dto'::jsonb)->'items'->0->'github') = array['pushed_at', 'repo', 'stars'] and (:'dto'::jsonb)->'items'->0->'github'->>'repo' = 'dono/organizador'
 and (:'dto'::jsonb)->'items'->1->'github' = 'null', 'github só no item do GitHub');
select pg_temp.ok(strpos(:'dto', pg_temp.ref('rascunho')::text) = 0 and strpos(:'dto', 'Rascunho secreto') = 0, 'rascunho fora do DTO');
select pg_temp.ok((:'dto'::jsonb)->'categories' = jsonb_build_array(jsonb_build_object('id', pg_temp.ref('automacao'), 'name', 'Automação')), 'categoria só com rascunho fica fora');
select pg_temp.ok((:'dto'::jsonb)->'github_due' = 'true', 'item do GitHub nunca consultado está vencido');

-- Membro.
update app_private.installation_modules set enabled = false where key = 'shelf';
set local role authenticated;
select pg_temp.login('member');
select pg_temp.refused('select public.app_shelf()', 'Este recurso está desativado nesta plataforma.', 'módulo desligado recusa o membro');
select pg_temp.login('admin');
select pg_temp.ok(public.app_shelf() ? 'items', 'admin lê a Prateleira com o módulo desligado');
select pg_temp.ok(jsonb_array_length(public.app_admin_shelf()->'items') = 3, 'painel lê com o módulo desligado');
select pg_temp.ok(public.app_shelf()->'github_due' = 'false' and public.app_admin_shelf()->'github_due' = 'false',
 'com o módulo desligado, nada vence, mesmo com item do GitHub nunca consultado');
reset role;
update app_private.installation_modules set enabled = true where key = 'shelf';
set local role authenticated;
select pg_temp.login('member');
select public.app_shelf() as member_dto \gset
reset role;
select pg_temp.ok(:'member_dto'::jsonb = :'dto'::jsonb, 'membro recebe o mesmo DTO do visitante');

-- Painel.
set local role authenticated;
select pg_temp.login('admin');
select public.app_admin_shelf() as admin_dto \gset
reset role;
select pg_temp.ok((select array_agg(x->>'name' || ':' || (x->>'item_count') order by n) from jsonb_array_elements(:'admin_dto'::jsonb->'categories') with ordinality c(x, n))
 = array['Automação:1', 'Texto:1'], 'painel com todas as categorias e a contagem com rascunhos');
select pg_temp.ok((select array_agg(x->>'status' order by n) from jsonb_array_elements(:'admin_dto'::jsonb->'items') with ordinality i(x, n)) = array['published', 'published', 'draft']
 and not exists(select 1 from jsonb_array_elements(:'admin_dto'::jsonb->'items') x where pg_temp.keys(x) <> array['alternative_to', 'category_id', 'cost', 'description',
 'featured', 'getting_started', 'github', 'id', 'kind', 'level', 'name', 'preview_path', 'requirements', 'status', 'tested', 'url', 'uses']), 'painel com todos os itens e o estado');

-- Sitemap e contexto.
set local role anon;
select pg_temp.ok(public.app_portal_sitemap()->'shelf' = 'true', 'sitemap com a Prateleira ligada');
reset role;
update app_private.installation_modules set enabled = false where key = 'shelf';
set local role anon;
select pg_temp.ok(public.app_portal_sitemap()->'shelf' = 'false', 'sitemap sem a Prateleira desligada');
reset role;
set local role authenticated;
select pg_temp.login('admin');
select pg_temp.ok(public.app_admin_set_module('shelf', true)->>'shelf' = 'true', 'admin liga a Prateleira');
reset role;
set local role anon;
select pg_temp.ok(public.app_public_context()->>'shelf_name' = 'Ferramentas', 'contexto público com o nome ligado');
reset role;

-- Papéis.
set local role authenticated;
do $$
declare actor_role text; statement text;
begin
 foreach actor_role in array array['member', 'instructor'] loop
  perform pg_temp.login(actor_role);
  foreach statement in array array['select public.app_admin_shelf()', $q$select public.app_admin_save_shelf('X', '')$q$,
   $q$select public.app_admin_save_shelf_category(null, 'X')$q$, format('select public.app_admin_delete_shelf_category(%L)', pg_temp.ref('texto')),
   format('select public.app_admin_save_shelf_item(null, %L)', pg_temp.item()), format('select public.app_admin_delete_shelf_item(%L)', pg_temp.ref('editor')),
   $q$select public.app_admin_reorder_shelf('{}')$q$] loop
   perform pg_temp.denied(statement, 'P0001', actor_role || ' recusado em ' || statement);
  end loop;
 end loop;
end $$;
reset role;

-- Ordem.
select array_agg(id order by order_index desc, id) as reversed from public.shelf_items \gset
select pg_temp.audits('shelf') as shelf_audits \gset
set local role authenticated;
select pg_temp.login('admin');
select public.app_admin_reorder_shelf(:'reversed');
reset role;
select pg_temp.ok(array(select id from public.shelf_items order by order_index) = :'reversed'::uuid[]
 and array(select order_index from public.shelf_items order by order_index) = array[0, 1, 2], 'ordem gravada de 0 a n-1');
select pg_temp.ok(pg_temp.audits('shelf') = :shelf_audits + 1 and exists(select 1 from public.audit_events where target_type = 'shelf' and action = 'update' and reason = 'Ordem dos itens'),
 'nova ordem auditada uma vez');
set local role authenticated;
select public.app_admin_reorder_shelf(:'reversed');
select pg_temp.refused(format('select public.app_admin_reorder_shelf(%L)', (:'reversed'::uuid[])[1:2]), 'A lista de itens mudou. Recarregue a página e tente de novo.', 'lista sem um id');
select pg_temp.refused(format('select public.app_admin_reorder_shelf(%L)', (:'reversed'::uuid[])[1:2] || (:'reversed'::uuid[])[1]), 'A lista de itens mudou. Recarregue a página e tente de novo.', 'lista com id repetido');
select pg_temp.refused(format('select public.app_admin_reorder_shelf(%L)', (:'reversed'::uuid[])[1:2] || gen_random_uuid()), 'A lista de itens mudou. Recarregue a página e tente de novo.', 'lista com id de fora');
select pg_temp.refused(format('select public.app_admin_reorder_shelf(%L)', :'reversed'::uuid[] || gen_random_uuid()), 'A lista de itens mudou. Recarregue a página e tente de novo.', 'lista com id a mais');
reset role;
select pg_temp.ok(pg_temp.audits('shelf') = :shelf_audits + 1 and array(select id from public.shelf_items order by order_index) = :'reversed'::uuid[], 'repetir e recusar não mudam nem auditam');

-- Exclusão.
set local role authenticated;
select pg_temp.login('admin');
select public.app_admin_delete_shelf_item(:'editor');
select pg_temp.refused(format('select public.app_admin_delete_shelf_item(%L)', :'editor'), 'Item indisponível.', 'excluir item inexistente');
select pg_temp.refused(format('select public.app_admin_delete_shelf_category(%L)', :'automacao'), 'Esta categoria tem itens. Mude esses itens de categoria antes de excluir.', 'categoria com item recusa');
select pg_temp.refused(format('select public.app_admin_delete_shelf_category(%L)', gen_random_uuid()), 'Categoria indisponível.', 'excluir categoria inexistente');
select public.app_admin_save_shelf_category(null, 'Vazia')->>'id' as vazia \gset
select public.app_admin_delete_shelf_category(:'vazia');
reset role;
select pg_temp.ok(not exists(select 1 from public.shelf_items where id = :'editor')
 and exists(select 1 from public.audit_events where target_type = 'shelf_items' and action = 'delete' and target_id = :'editor' and reason = 'Editor'), 'item excluído com o nome na auditoria');
select pg_temp.ok(not exists(select 1 from public.shelf_categories where id = :'vazia')
 and exists(select 1 from public.audit_events where target_type = 'shelf_categories' and action = 'delete' and target_id = :'vazia' and reason = 'Vazia'), 'categoria vazia excluída com o nome na auditoria');

-- GitHub, como a Edge.
update app_private.installation_modules set enabled = false where key = 'shelf';
set local role service_role;
select pg_temp.ok(public.app_shelf_github_claim() = '[]', 'claim vazio com o módulo desligado');
reset role;
update app_private.installation_modules set enabled = true where key = 'shelf';
delete from public.shelf_items where id <> pg_temp.ref('organizador');
insert into public.shelf_items(name, url, kind, description, status, order_index)
select 'Repo ' || n, 'https://github.com/dono/repo-' || n, 'tool', 'Repositório', 'published', 10 + n from generate_series(1, 11) n
union all select 'Rascunho do GitHub', 'https://github.com/dono/rascunho-gh', 'tool', 'Rascunho', 'draft', 1
union all select 'Fora do GitHub', 'https://exemplo.com.br/fora', 'tool', 'Fora', 'published', 2;
-- A prévia do site em dia: o vencimento dela é de shelf_preview.sql.
update public.shelf_items set preview_checked_at = now() where github_repo is null;
set local role service_role;
select public.app_shelf_github_claim() as claim1 \gset
select public.app_shelf_github_claim() as claim2 \gset
select pg_temp.ok(public.app_shelf_github_claim() = '[]', 'terceiro claim vazio');
reset role;
select pg_temp.ok(jsonb_array_length(:'claim1') = 10 and not exists(select 1 from jsonb_array_elements(:'claim1'::jsonb) x where pg_temp.keys(x) <> array['id', 'repo'])
 and :'claim1'::jsonb @> jsonb_build_array(jsonb_build_object('id', pg_temp.ref('organizador'), 'repo', 'dono/organizador')), 'primeiro claim com 10 itens {id, repo}');
select pg_temp.ok((select array_agg(x->>'repo' order by x->>'repo') from jsonb_array_elements(:'claim2'::jsonb) x) = array['dono/repo-10', 'dono/repo-11'], 'segundo claim com os 2 restantes');
select pg_temp.ok((select count(*) from public.shelf_items where github_checked_at = now() - interval '23 hours') = 12 and not exists(select 1 from public.shelf_items where status = 'draft' and github_checked_at is not null),
 'claim reserva por 1 h (consulta de 23 h atrás) só os publicados do GitHub');
select pg_temp.ok(app_private.shelf_json()->'github_due' = 'false', 'nada vencido depois dos claims');
update public.shelf_items set github_checked_at = now() - interval '25 hours' where name = 'Repo 1';
insert into refs select 'repo1', id from public.shelf_items where name = 'Repo 1';
select pg_temp.ok(app_private.shelf_json()->'github_due' = 'true', 'item consultado há 25 h vence');
set local role service_role;
select pg_temp.ok(public.app_shelf_github_claim() = jsonb_build_array(jsonb_build_object('id', pg_temp.ref('repo1'), 'repo', 'dono/repo-1')),
 'item consultado há 25 h volta no claim');

-- Resultado do GitHub.
select pg_temp.ok(public.app_shelf_github_save(jsonb_build_array(jsonb_build_object('id', pg_temp.ref('organizador'), 'repo', 'dono/organizador', 'stars', 1234,
 'pushed_at', '2026-11-20T10:00:00Z'))) = 1, 'resultado grava e conta 1');
select pg_temp.ok(public.app_shelf_github_save(jsonb_build_array(jsonb_build_object('id', pg_temp.ref('organizador'), 'repo', 'dono/outro', 'stars', 1,
 'pushed_at', null))) = 0, 'resultado de outro repositório não grava');
reset role;
select pg_temp.ok((select github_stars = 1234 and github_pushed_at = '2026-11-20T10:00:00Z' and github_checked_at = now() from public.shelf_items where id = pg_temp.ref('organizador')),
 'números e consulta gravados');
set local role service_role;
select pg_temp.ok(public.app_shelf_github_save(jsonb_build_array(jsonb_build_object('id', pg_temp.ref('organizador'), 'repo', 'dono/organizador', 'retry', true))) = 0,
 'retry não conta como dado');
reset role;
select pg_temp.ok((select github_stars = 1234 and github_pushed_at is not null and github_checked_at between now() - interval '23 hours 1 minute' and now() - interval '22 hours 59 minutes'
 from public.shelf_items where id = pg_temp.ref('organizador')), 'retry mantém os números e adia uma hora');
select pg_temp.ok(app_private.shelf_json()->'github_due' = 'false', 'item adiado pelo retry não vence para a página antes de 1 h');
set local role service_role;
select pg_temp.refused(format('select public.app_shelf_github_save(%L)', p), 'Resultado do GitHub inválido.', l) from (values
 (jsonb_build_array(jsonb_build_object('id', pg_temp.ref('organizador'), 'repo', 'dono/organizador', 'stars', -1, 'pushed_at', null)), 'estrelas negativas'),
 (jsonb_build_array(jsonb_build_object('id', pg_temp.ref('organizador'), 'repo', 'dono/organizador', 'stars', '10', 'pushed_at', null)), 'estrelas em texto'),
 (jsonb_build_array(jsonb_build_object('id', pg_temp.ref('organizador'), 'repo', 'dono/organizador', 'stars', 1.5, 'pushed_at', null)), 'estrelas fracionárias'),
 (jsonb_build_array(jsonb_build_object('id', pg_temp.ref('organizador'), 'repo', 'dono/organizador', 'stars', 1, 'pushed_at', 'ontem')), 'data que não é ISO'),
 (jsonb_build_array(jsonb_build_object('id', pg_temp.ref('organizador'), 'repo', 'dono/organizador', 'stars', 1)), 'sem a data'),
 (jsonb_build_array(jsonb_build_object('id', pg_temp.ref('organizador'), 'repo', 'dono/organizador', 'retry', false)), 'retry falso'),
 (jsonb_build_array(jsonb_build_object('id', 'abc', 'repo', 'dono/organizador', 'retry', true)), 'id que não é UUID'),
 (jsonb_build_array('"texto"'::jsonb), 'elemento que não é objeto'),
 (jsonb_build_object('id', pg_temp.ref('organizador'), 'repo', 'dono/organizador', 'stars', 1, 'pushed_at', null), 'objeto no lugar da lista')
) v(p, l);
reset role;

-- Troca de link: os números antigos somem e o resultado atrasado do repositório antigo não grava.
select pg_temp.audits('shelf_items') as item_audits \gset
set local role authenticated;
select pg_temp.login('admin');
select public.app_admin_save_shelf_item(pg_temp.ref('organizador'), pg_temp.item('{"url":"https://github.com/dono/outro"}'));
reset role;
select pg_temp.ok((select github_repo = 'dono/outro' and github_stars is null and github_pushed_at is null and github_checked_at is null
 from public.shelf_items where id = pg_temp.ref('organizador')), 'link novo zera os números e a consulta');
set local role service_role;
select pg_temp.ok(public.app_shelf_github_save(jsonb_build_array(jsonb_build_object('id', pg_temp.ref('organizador'), 'repo', 'dono/organizador', 'stars', 99,
 'pushed_at', '2026-11-21T10:00:00Z'))) = 0, 'resultado atrasado do link antigo não grava');
select pg_temp.ok(public.app_shelf_github_save(jsonb_build_array(jsonb_build_object('id', pg_temp.ref('organizador'), 'repo', 'dono/outro', 'stars', 5,
 'pushed_at', null))) = 1, 'resultado do link novo grava');
reset role;
set local role authenticated;
select public.app_admin_save_shelf_item(pg_temp.ref('organizador'), pg_temp.item('{"url":"https://github.com/dono/outro","description":"Outra descrição"}'));
select public.app_admin_save_shelf_item(pg_temp.ref('organizador'), pg_temp.item('{"url":"https://github.com/dono/outro","description":"Outra descrição"}'));
reset role;
select pg_temp.ok((select github_stars = 5 and description = 'Outra descrição' from public.shelf_items where id = pg_temp.ref('organizador')), 'salvar sem mudar o link mantém os números');
select pg_temp.ok(pg_temp.audits('shelf_items') = :item_audits + 2, 'edição auditada só quando muda');

-- Auditoria.
set local role authenticated;
select pg_temp.login('admin');
select pg_temp.ok(exists(select 1 from jsonb_array_elements(public.app_admin_audit('Ordem dos itens')->'items') x where x->>'target_label' = 'Prateleira'), 'alvo Prateleira');
select pg_temp.ok(exists(select 1 from jsonb_array_elements(public.app_admin_audit('Item da Prateleira')->'items') x where x->>'target_name' = 'Organizador'
 and x->>'target_path' = '/admin/prateleira/' || pg_temp.ref('organizador')), 'alvo Item da Prateleira com nome e endereço');
select pg_temp.ok(exists(select 1 from jsonb_array_elements(public.app_admin_audit('Categoria da Prateleira')->'items') x where x->>'target_name' = 'Automação'), 'alvo Categoria da Prateleira com nome');
select pg_temp.ok(exists(select 1 from jsonb_array_elements(public.app_admin_audit('Módulo Prateleira')->'items') x where x->>'action_label' = 'Ativação'), 'alvo Módulo Prateleira');
reset role;

-- Limite do claim: 30 por minuto na instalação.
delete from public.rate_limits where bucket = 'shelf_github';
set local role service_role;
do $$ begin for i in 1..30 loop perform public.app_shelf_github_claim(); end loop; end $$;
select pg_temp.refused('select public.app_shelf_github_claim()', 'Muitas solicitações. Aguarde um minuto.', 'a 31ª chamada no mesmo minuto recusa');
reset role;

select count(*) as shelf_assertions from shelf_checks;
rollback;
