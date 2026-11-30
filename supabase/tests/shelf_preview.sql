\set ON_ERROR_STOP on
begin;

create temporary table preview_checks(name text primary key);
grant insert on preview_checks to anon, authenticated, service_role;
create function pg_temp.ok(condition boolean, label text) returns void language plpgsql as $$
begin
 if condition is distinct from true then raise exception 'FAIL: %', label; end if;
 insert into preview_checks values(label);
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
-- Caminho no formato que a Edge grava, com um dígito hexadecimal repetido.
create function pg_temp.p(c text, ext text default 'png') returns text language sql immutable as $$
 select 'shelf/' || repeat(c, 16) || '-' || repeat(c, 8) || '.' || ext
$$;
create function pg_temp.trash() returns text[] language sql as $$
 select coalesce(array_agg(path order by path), '{}') from app_private.shelf_preview_trash
$$;

-- Admin com segundo fator, para as RPCs do painel.
create temporary table actors as select gen_random_uuid() as actor_id, gen_random_uuid() as session_id;
grant select on actors to anon, authenticated, service_role;
insert into auth.users(id, email, email_confirmed_at, aud, role, raw_app_meta_data, raw_user_meta_data)
select actor_id, actor_id || '@example.test', now(), 'authenticated', 'authenticated', '{"icarus_server_created":true}', '{"full_name":"DEMONSTRAÇÃO admin"}' from actors;
update public.profiles p set role = 'admin', onboarding_complete = true from actors a where p.id = a.actor_id;
insert into auth.sessions(id, user_id, created_at, updated_at, aal) select session_id, actor_id, now(), now(), 'aal2' from actors;
insert into public.app_sessions(id, user_id, expires_at) select session_id, actor_id, now() + interval '1 hour' from actors;
insert into auth.mfa_factors(id, user_id, friendly_name, factor_type, status, created_at, updated_at)
select gen_random_uuid(), actor_id, 'Demonstração', 'totp', 'verified', now(), now() from actors;
create function pg_temp.login() returns void language sql as $$
 select set_config('request.jwt.claims', jsonb_build_object('sub', actor_id, 'session_id', session_id, 'aal', 'aal2', 'role', 'authenticated')::text, true) from actors
$$;
-- Id e link de cada item criado pelo teste, para as funções lerem com o papel da API.
create temporary table refs(key text primary key, id uuid, url text);
grant select on refs to anon, authenticated, service_role;
create function pg_temp.ref(p_key text) returns uuid language sql as $$ select id from refs where key = p_key $$;
-- As 14 chaves de app_admin_save_shelf_item a partir da linha gravada, com as mudanças por cima.
create function pg_temp.item(p_key text, patch jsonb default '{}') returns jsonb language sql as $$
 select jsonb_build_object('name', name, 'url', url, 'kind', kind, 'category_id', category_id, 'description', description, 'uses', to_jsonb(uses),
  'alternative_to', alternative_to, 'getting_started', getting_started, 'level', level, 'requirements', to_jsonb(requirements), 'cost', cost,
  'tested', tested, 'featured', featured, 'status', status) || patch
 from public.shelf_items where id = pg_temp.ref(p_key)
$$;
create function pg_temp.result(p_key text, extra jsonb) returns jsonb language sql as $$
 select jsonb_build_object('id', id, 'url', url) || extra from refs where key = p_key
$$;
create function pg_temp.save(results jsonb, removed text[] default '{}') returns integer language sql as $$
 select public.app_shelf_preview_save(results, removed)
$$;

-- Estrutura.
select pg_temp.ok((select array_agg(column_name || ':' || data_type || ':' || is_nullable order by column_name) from information_schema.columns
 where table_schema = 'public' and table_name = 'shelf_items' and column_name like 'preview%') = array['preview_checked_at:timestamp with time zone:YES', 'preview_path:text:YES'],
 'colunas preview_path e preview_checked_at, nulas por padrão');
select pg_temp.denied(format($q$insert into public.shelf_items(name, url, kind, description, preview_path) values ('X', 'https://exemplo.com', 'tool', 'X', %L)$q$, p), '23514', l)
from (values ('logo/light-x.png', 'caminho fora do prefixo shelf/ recusado na tabela'), ('shelf/../logo.png', 'caminho com .. recusado na tabela'),
 ('shelf/0123456789abcdef-01234567.svg', 'SVG recusado na tabela'), ('shelf/0123456789ABCDEF-01234567.png', 'hexadecimal maiúsculo recusado na tabela')) v(p, l);
select pg_temp.ok((select relrowsecurity from pg_class where oid = 'app_private.shelf_preview_trash'::regclass), 'lixeira com RLS');
select pg_temp.ok(not has_table_privilege(r, 'app_private.shelf_preview_trash', 'SELECT,INSERT,UPDATE,DELETE'), 'lixeira fechada para ' || r)
from unnest(array['anon', 'authenticated', 'service_role']) r;
select pg_temp.ok((select public and file_size_limit = 1048576 and allowed_mime_types = array['image/png', 'image/webp', 'image/svg+xml', 'image/jpeg', 'image/gif']
 from storage.buckets where id = 'icarus-brand'), 'bucket icarus-brand com 1 MB e GIF');

-- Privilégios: as duas novas só para a Edge.
select pg_temp.ok(not has_function_privilege(r, f, 'execute') and has_function_privilege('service_role', f, 'execute'), f || ' fechada para ' || r)
from unnest(array['public', 'anon', 'authenticated']) r, unnest(array['public.app_shelf_preview_claim()', 'public.app_shelf_preview_save(jsonb,text[])']) f;
select pg_temp.ok(not exists(select 1 from pg_proc where oid in ('public.app_shelf_preview_claim()'::regprocedure, 'public.app_shelf_preview_save(jsonb,text[])'::regprocedure)
 and not (prosecdef and proconfig = array['search_path=""'])), 'novas são security definer com search_path vazio');
select pg_temp.ok((select proconfig = array['search_path=""'] from pg_proc where oid = 'app_private.shelf_item_preview()'::regprocedure)
 and not has_function_privilege('public', 'app_private.shelf_item_preview()', 'execute'), 'gatilho com search_path vazio e fechado');
select pg_temp.ok(not has_function_privilege(r, 'app_private.shelf_json(boolean)', 'execute'), 'shelf_json continua fechado para ' || r)
from unnest(array['public', 'anon', 'authenticated', 'service_role']) r;
select pg_temp.ok(has_function_privilege('service_role', 'public.app_shelf_github_claim()', 'execute') and not has_function_privilege('authenticated', 'public.app_shelf_github_claim()', 'execute'),
 'par do GitHub como estava');

-- Itens: um do GitHub, seis sites publicados e um rascunho fora do GitHub.
update app_private.installation_modules set enabled = true where key = 'shelf';
insert into public.shelf_items(name, url, kind, description, status, order_index, github_checked_at)
select 'Repo', 'https://github.com/dono/repo', 'tool', 'Repositório', 'published', 0, now()
union all select 'Site ' || n, 'https://site-' || n || '.example.com/', 'app', 'Site', 'published', n, null from generate_series(1, 6) n
union all select 'Rascunho', 'https://rascunho.example.com/', 'app', 'Rascunho', 'draft', 9, null;
insert into refs select case when name = 'Repo' then 'repo' when name = 'Rascunho' then 'draft' else 's' || substr(name, 6) end, id, url from public.shelf_items;

-- DTO: preview_path em todo item, preenchido só fora do GitHub.
update public.shelf_items set preview_path = pg_temp.p('a') where id = pg_temp.ref('s1');
update public.shelf_items set preview_path = pg_temp.p('9') where id = pg_temp.ref('repo');
update public.shelf_items set preview_path = pg_temp.p('8') where id = pg_temp.ref('draft');
set local role authenticated;
select pg_temp.login();
select public.app_shelf() as dto \gset
select public.app_admin_shelf() as admin_dto \gset
reset role;
select pg_temp.ok(not exists(select 1 from jsonb_array_elements(:'dto'::jsonb->'items') x where not x ? 'preview_path'), 'todo item do DTO com preview_path');
select pg_temp.ok((select jsonb_object_agg(x->>'name', x->'preview_path') from jsonb_array_elements(:'dto'::jsonb->'items') x)
 = jsonb_build_object('Repo', null, 'Site 1', pg_temp.p('a'), 'Site 2', null, 'Site 3', null, 'Site 4', null, 'Site 5', null, 'Site 6', null),
 'caminho só no item fora do GitHub, nulo no do GitHub mesmo com valor na linha e sem o rascunho');
select pg_temp.ok((select x->>'preview_path' from jsonb_array_elements(:'admin_dto'::jsonb->'items') x where x->>'name' = 'Rascunho') = pg_temp.p('8'), 'painel com o caminho do rascunho');
update public.shelf_items set preview_path = null where id in (pg_temp.ref('repo'), pg_temp.ref('draft'));
select pg_temp.ok(pg_temp.trash() = array[pg_temp.p('8'), pg_temp.p('9')], 'caminho que sai da linha vai para a lixeira');
delete from app_private.shelf_preview_trash;

-- Vencimento: a mesma chave github_due da 2.18.0 cobre as prévias e a lixeira.
select pg_temp.ok(app_private.shelf_json()->'github_due' = 'true', 'site publicado nunca consultado vence, com o GitHub em dia');
update app_private.installation_modules set enabled = false where key = 'shelf';
select pg_temp.ok(app_private.shelf_json()->'github_due' = 'false', 'com o módulo desligado, nada vence');
update app_private.installation_modules set enabled = true where key = 'shelf';
update public.shelf_items set preview_checked_at = now() - interval '23 hours 59 minutes' where id <> pg_temp.ref('repo') and status = 'published';
select pg_temp.ok(app_private.shelf_json()->'github_due' = 'false', 'consultado há menos de 24 h não vence, nem o rascunho nunca consultado');
update public.shelf_items set preview_checked_at = now() - interval '24 hours 1 minute' where id = pg_temp.ref('s4');
select pg_temp.ok(app_private.shelf_json()->'github_due' = 'true', 'consultado há mais de 24 h vence');
update public.shelf_items set preview_checked_at = now() where id = pg_temp.ref('s4');
insert into app_private.shelf_preview_trash(path, tried_at) values (pg_temp.p('b'), now() - interval '30 minutes');
select pg_temp.ok(app_private.shelf_json()->'github_due' = 'false', 'lixeira tentada há menos de 1 h não vence');
insert into app_private.shelf_preview_trash(path) values (pg_temp.p('c'));
select pg_temp.ok(app_private.shelf_json()->'github_due' = 'true', 'lixeira por apagar vence');
update app_private.installation_modules set enabled = false where key = 'shelf';
set local role service_role;
select pg_temp.ok(public.app_shelf_preview_claim() = '{"items":[],"trash":[]}', 'claim vazio com o módulo desligado');
reset role;
update app_private.installation_modules set enabled = true where key = 'shelf';

-- Claim: até 5 sites publicados, os nunca consultados primeiro, e a lixeira por apagar. O arquivo da prévia do Site 1 está no bucket.
insert into storage.objects(bucket_id, name, created_at) values ('icarus-brand', pg_temp.p('a'), now() - interval '25 hours');
update public.shelf_items set preview_checked_at = now() - interval '25 hours' where id <> pg_temp.ref('repo') and status = 'published';
update public.shelf_items set preview_checked_at = null where id = pg_temp.ref('s6');
set local role service_role;
select public.app_shelf_preview_claim() as claim1 \gset
select public.app_shelf_preview_claim() as claim2 \gset
select pg_temp.ok(public.app_shelf_preview_claim() = '{"items":[],"trash":[]}', 'terceiro claim vazio');
reset role;
select pg_temp.ok(pg_temp.keys(:'claim1') = array['items', 'trash'] and not exists(select 1 from jsonb_array_elements(:'claim1'::jsonb->'items') x where pg_temp.keys(x) <> array['id', 'path', 'url']),
 'claim {items:[{id,url,path}],trash}');
select pg_temp.ok((select array_agg(x->>'id' order by n) from jsonb_array_elements(:'claim1'::jsonb->'items') with ordinality i(x, n))
 = array[pg_temp.ref('s1'), pg_temp.ref('s2'), pg_temp.ref('s3'), pg_temp.ref('s4'), pg_temp.ref('s6')]::text[], 'cinco itens, o nunca consultado entre eles, na ordem da página');
select pg_temp.ok((:'claim1'::jsonb)->'items'->0 = jsonb_build_object('id', pg_temp.ref('s1'), 'url', 'https://site-1.example.com/', 'path', pg_temp.p('a'))
 and (:'claim1'::jsonb)->'items'->1->'path' = 'null', 'claim com o link e o caminho atual');
select pg_temp.ok((:'claim1'::jsonb)->'trash' = jsonb_build_array(pg_temp.p('c')) and (:'claim2'::jsonb)->'trash' = '[]', 'lixeira só com o caminho por apagar, uma vez');
select pg_temp.ok((select array_agg(x->>'id') from jsonb_array_elements(:'claim2'::jsonb->'items') x) = array[pg_temp.ref('s5')]::text[], 'segundo claim com o restante');
select pg_temp.ok((select count(*) from public.shelf_items where preview_checked_at = now() - interval '23 hours') = 6
 and (select preview_checked_at is null from public.shelf_items where id = pg_temp.ref('draft')) and (select preview_checked_at is null from public.shelf_items where id = pg_temp.ref('repo')),
 'claim reserva por 1 h (consulta de 23 h atrás) só os sites publicados');
select pg_temp.ok((select tried_at = now() from app_private.shelf_preview_trash where path = pg_temp.p('c')) and (select tried_at < now() from app_private.shelf_preview_trash where path = pg_temp.p('b')),
 'lixeira entregue marcada como tentada agora');
select pg_temp.ok(app_private.shelf_json()->'github_due' = 'false', 'nada vencido depois dos claims');
select pg_temp.ok(not exists(select 1 from public.rate_limits where bucket = 'shelf_github') and exists(select 1 from public.rate_limits where bucket = 'shelf_preview'), 'claim com limite próprio');

-- Varredura: arquivo shelf/ com mais de 1 dia que nenhum item usa entra na lixeira, como o envio de uma rodada que morreu
-- antes do save; caminho que um item voltou a usar sai da lixeira e nunca é entregue.
delete from app_private.shelf_preview_trash;
update public.shelf_items set preview_path = pg_temp.p('8') where id = pg_temp.ref('s2');
insert into storage.objects(bucket_id, name, created_at) values
 ('icarus-brand', pg_temp.p('7'), now() - interval '25 hours'), ('icarus-brand', pg_temp.p('8'), now() - interval '25 hours'),
 ('icarus-brand', pg_temp.p('9', 'gif'), now() - interval '23 hours'),
 ('icarus-brand', 'shelf/outro-arquivo.png', now() - interval '25 hours'), ('icarus-private', pg_temp.p('6'), now() - interval '25 hours');
insert into app_private.shelf_preview_trash(path, tried_at) values (pg_temp.p('8'), null), (pg_temp.p('4'), now());
set local role service_role;
select public.app_shelf_preview_claim() as sweep \gset
select pg_temp.ok(public.app_shelf_preview_claim()->'trash' = '[]', 'varrido entregue uma vez');
reset role;
select pg_temp.ok((:'sweep'::jsonb)->'trash' = jsonb_build_array(pg_temp.p('7')), 'claim entrega o arquivo antigo sem uso e nunca o caminho em uso');
select pg_temp.ok(pg_temp.trash() = array[pg_temp.p('4'), pg_temp.p('7')],
 'caminho em uso sai da lixeira; o de menos de 1 dia, o fora do formato e o de outro bucket não entram');
select pg_temp.ok((select tried_at = now() from app_private.shelf_preview_trash where path = pg_temp.p('7')), 'varrido marcado como tentado');
update public.shelf_items set preview_path = null where id = pg_temp.ref('s2');

-- Caminho sem arquivo no bucket (apagado à mão no painel do Supabase, ou pela lixeira de outra rodada durante uma troca de
-- link): o claim entrega path nulo, a Edge envia a imagem de novo e o save leva o caminho morto à lixeira.
update public.shelf_items set preview_path = pg_temp.p('5'), preview_checked_at = now() - interval '25 hours' where id = pg_temp.ref('s3');
update public.shelf_items set preview_checked_at = now() - interval '25 hours' where id = pg_temp.ref('s1');
set local role service_role;
select public.app_shelf_preview_claim() as missing \gset
select pg_temp.ok((:'missing'::jsonb)->'items' = jsonb_build_array(
  jsonb_build_object('id', pg_temp.ref('s1'), 'url', 'https://site-1.example.com/', 'path', pg_temp.p('a')),
  jsonb_build_object('id', pg_temp.ref('s3'), 'url', 'https://site-3.example.com/', 'path', null)),
 'claim entrega path nulo quando o arquivo do item não está no bucket, e o caminho quando está');
select pg_temp.ok(pg_temp.save(jsonb_build_array(pg_temp.result('s3', jsonb_build_object('path', pg_temp.p('0'))))) = 1, 'a imagem enviada de novo grava e conta 1');
reset role;
select pg_temp.ok((select preview_path = pg_temp.p('0') from public.shelf_items where id = pg_temp.ref('s3')) and pg_temp.p('5') = any(pg_temp.trash()),
 'o caminho sem arquivo sai do item para a lixeira');
update public.shelf_items set preview_path = null where id = pg_temp.ref('s3');

-- Save: só o resultado do link reservado grava; a imagem substituída vai para a lixeira.
delete from app_private.shelf_preview_trash;
set local role service_role;
select pg_temp.ok(pg_temp.save(jsonb_build_array(pg_temp.result('s1', jsonb_build_object('path', pg_temp.p('d'))))) = 1, 'imagem nova grava e conta 1');
reset role;
select pg_temp.ok((select preview_path = pg_temp.p('d') and preview_checked_at = now() from public.shelf_items where id = pg_temp.ref('s1')), 'caminho e consulta gravados');
select pg_temp.ok(pg_temp.trash() = array[pg_temp.p('a')], 'imagem substituída na lixeira');
set local role service_role;
select pg_temp.ok(pg_temp.save(jsonb_build_array(pg_temp.result('s1', jsonb_build_object('path', pg_temp.p('d'))))) = 0, 'a mesma imagem não conta');
select pg_temp.ok(pg_temp.save(jsonb_build_array(pg_temp.result('s1', '{"path":null}'))) = 1, 'site que ficou sem imagem tira a dele e conta 1');
select pg_temp.ok(pg_temp.save(jsonb_build_array(pg_temp.result('s2', '{"path":null}'))) = 0, 'site sem imagem continua sem e não conta');
reset role;
select pg_temp.ok((select preview_path is null and preview_checked_at = now() from public.shelf_items where id = pg_temp.ref('s1'))
 and (select preview_path is null and preview_checked_at = now() from public.shelf_items where id = pg_temp.ref('s2')), 'sem imagem até a consulta seguinte');
select pg_temp.ok(pg_temp.trash() = array[pg_temp.p('a'), pg_temp.p('d')], 'imagem tirada na lixeira');
update public.shelf_items set preview_path = pg_temp.p('e') where id = pg_temp.ref('s3');
set local role service_role;
select pg_temp.ok(pg_temp.save(jsonb_build_array(pg_temp.result('s3', '{"retry":true}'))) = 0, 'retry não conta');
reset role;
select pg_temp.ok((select preview_path = pg_temp.p('e') and preview_checked_at = now() - interval '23 hours' from public.shelf_items where id = pg_temp.ref('s3')),
 'retry mantém a imagem e adia uma hora');
set local role service_role;
select pg_temp.ok(pg_temp.save(jsonb_build_array(jsonb_build_object('id', pg_temp.ref('s4'), 'url', 'https://outro.example.com/', 'path', pg_temp.p('f')),
 jsonb_build_object('id', gen_random_uuid(), 'url', 'https://sumiu.example.com/', 'path', pg_temp.p('1')),
 jsonb_build_object('id', pg_temp.ref('s4'), 'url', 'https://outro.example.com/', 'path', null),
 jsonb_build_object('id', pg_temp.ref('s4'), 'url', 'https://outro.example.com/', 'retry', true),
 pg_temp.result('repo', jsonb_build_object('path', pg_temp.p('2'))))) = 0, 'link diferente, item excluído e item do GitHub não gravam');
reset role;
select pg_temp.ok((select preview_path is null and preview_checked_at = now() - interval '23 hours' from public.shelf_items where id = pg_temp.ref('s4'))
 and (select preview_path is null and preview_checked_at is null from public.shelf_items where id = pg_temp.ref('repo')), 'nada mudou nessas linhas');
select pg_temp.ok(pg_temp.trash() = array[pg_temp.p('1'), pg_temp.p('2'), pg_temp.p('a'), pg_temp.p('d'), pg_temp.p('f')], 'a imagem enviada que não gravou vai para a lixeira');
set local role service_role;
select pg_temp.ok(pg_temp.save('[]', array[pg_temp.p('a'), pg_temp.p('f'), pg_temp.p('7')]) = 0, 'apagados do bucket saem da lixeira');
reset role;
select pg_temp.ok(pg_temp.trash() = array[pg_temp.p('1'), pg_temp.p('2'), pg_temp.p('d')], 'só os apagados saíram');
set local role service_role;
select pg_temp.refused(format('select public.app_shelf_preview_save(%L, %L)', p, r), 'Resultado da prévia inválido.', l) from (values
 ('{}'::jsonb, '{}'::text[], 'objeto no lugar da lista'),
 ('["texto"]', '{}', 'elemento que não é objeto'),
 (jsonb_build_array(jsonb_build_object('id', 'abc', 'url', 'https://site-1.example.com/', 'path', null)), '{}', 'id que não é UUID'),
 (jsonb_build_array(jsonb_build_object('id', pg_temp.ref('s1'), 'url', 1, 'path', null)), '{}', 'link que não é texto'),
 (jsonb_build_array(jsonb_build_object('id', pg_temp.ref('s1'), 'url', 'https://site-1.example.com/')), '{}', 'sem path nem retry'),
 (jsonb_build_array(jsonb_build_object('id', pg_temp.ref('s1'), 'url', 'https://site-1.example.com/', 'path', 'logo/light-x.png')), '{}', 'caminho fora do formato'),
 (jsonb_build_array(jsonb_build_object('id', pg_temp.ref('s1'), 'url', 'https://site-1.example.com/', 'path', 1)), '{}', 'caminho que não é texto'),
 (jsonb_build_array(jsonb_build_object('id', pg_temp.ref('s1'), 'url', 'https://site-1.example.com/', 'retry', false)), '{}', 'retry falso'),
 (jsonb_build_array(jsonb_build_object('id', pg_temp.ref('s1'), 'url', 'https://site-1.example.com/', 'retry', true, 'path', null)), '{}', 'retry com caminho'),
 (jsonb_build_array(jsonb_build_object('id', pg_temp.ref('s1'), 'url', 'https://site-1.example.com/', 'path', null, 'stars', 1)), '{}', 'chave a mais'),
 ('[]', array['share/x.png'], 'apagado fora do prefixo'),
 ('[]', array[null], 'apagado nulo'),
 ('[]', null, 'lista de apagados nula')
) v(p, r, l);
reset role;

-- Troca de link pelo painel tira a prévia na hora; o resultado atrasado do link antigo não grava.
update public.shelf_items set preview_path = pg_temp.p('3'), preview_checked_at = now() where id in (pg_temp.ref('s5'));
update public.shelf_items set preview_path = pg_temp.p('4'), preview_checked_at = now() where id in (pg_temp.ref('s6'));
delete from app_private.shelf_preview_trash;
select pg_temp.item('s5', '{"description":"Outra descrição"}') as item5, pg_temp.item('s6', '{"url":"https://novo.example.com/"}') as item6 \gset
set local role authenticated;
select pg_temp.login();
select public.app_admin_save_shelf_item(pg_temp.ref('s5'), :'item5');
select public.app_admin_save_shelf_item(pg_temp.ref('s6'), :'item6');
reset role;
update refs set url = 'https://novo.example.com/' where key = 's6';
select pg_temp.ok((select preview_path = pg_temp.p('3') and preview_checked_at = now() from public.shelf_items where id = pg_temp.ref('s5')), 'salvar sem mudar o link mantém a prévia');
select pg_temp.ok((select preview_path is null and preview_checked_at is null from public.shelf_items where id = pg_temp.ref('s6')), 'link novo zera a prévia e a consulta');
select pg_temp.ok(pg_temp.trash() = array[pg_temp.p('4')], 'a prévia do link antigo vai para a lixeira');
set local role service_role;
select pg_temp.ok(pg_temp.save(jsonb_build_array(jsonb_build_object('id', pg_temp.ref('s6'), 'url', 'https://site-6.example.com/', 'path', pg_temp.p('5')))) = 0,
 'resultado atrasado do link antigo não grava');
select pg_temp.ok(pg_temp.save(jsonb_build_array(pg_temp.result('s6', jsonb_build_object('path', pg_temp.p('6'))))) = 1, 'resultado do link novo grava');
reset role;
select pg_temp.ok(pg_temp.trash() = array[pg_temp.p('4'), pg_temp.p('5')], 'o envio atrasado também vai para a lixeira');
update public.shelf_items set url = 'https://github.com/dono/outro' where id = pg_temp.ref('s6');
select pg_temp.ok((select preview_path is null and github_repo = 'dono/outro' from public.shelf_items where id = pg_temp.ref('s6')) and pg_temp.p('6') = any(pg_temp.trash()),
 'item que passa a ser do GitHub perde a prévia');

-- Exclusão pelo painel deixa o arquivo para a próxima rodada apagar.
delete from app_private.shelf_preview_trash;
set local role authenticated;
select pg_temp.login();
select public.app_admin_delete_shelf_item(pg_temp.ref('s5'));
select public.app_admin_delete_shelf_item(pg_temp.ref('s2'));
reset role;
select pg_temp.ok(pg_temp.trash() = array[pg_temp.p('3')], 'item excluído com prévia deixa o arquivo na lixeira; sem prévia, nada');
select pg_temp.ok(app_private.shelf_json()->'github_due' = 'true', 'e a página pede a rodada que apaga');

-- Limite do claim: 30 por minuto na instalação.
delete from public.rate_limits where bucket = 'shelf_preview';
set local role service_role;
do $$ begin for i in 1..30 loop perform public.app_shelf_preview_claim(); end loop; end $$;
select pg_temp.refused('select public.app_shelf_preview_claim()', 'Muitas solicitações. Aguarde um minuto.', 'a 31ª chamada no mesmo minuto recusa');
reset role;

select count(*) as preview_assertions from preview_checks;
rollback;
