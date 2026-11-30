\set ON_ERROR_STOP on
begin;

create temporary table access_screen_checks(name text primary key);
grant insert on access_screen_checks to anon, authenticated, service_role;
create function pg_temp.ok(condition boolean, label text) returns void language plpgsql as $$
begin
 if condition is distinct from true then raise exception 'FAIL: %', label; end if;
 insert into access_screen_checks values(label);
end $$;
-- Recusa com a frase exata; sem recusa, a mensagem fica nula e a verificação falha.
create function pg_temp.refused(statement text, expected text, label text) returns void language plpgsql as $$
declare got text;
begin
 begin execute statement;
 exception when sqlstate 'P0001' or insufficient_privilege then get stacked diagnostics got = message_text;
 end;
 perform pg_temp.ok(got = expected, label);
end $$;
create function pg_temp.denied(statement text, code text, label text) returns void language plpgsql as $$
begin
 begin execute statement;
 exception when others then perform pg_temp.ok(sqlstate = code, label || ' (' || sqlstate || ')'); return;
 end;
 raise exception 'Operação permitida: %', label;
end $$;

-- A escolha da 202611300001: o banco ainda sem perfis é instalação nova e fica na Tela dividida.
select pg_temp.ok(not exists (select 1 from public.profiles) and app_private.access_screen_initial_layout() = 'split', 'sem perfis, a atualização escolhe a tela dividida');

create temporary table actors as
select role, gen_random_uuid() as actor_id, gen_random_uuid() as session_id
from unnest(array['admin', 'admin_aal1', 'member', 'instructor']) as role;
grant select on actors to anon, authenticated, service_role;
insert into auth.users(id, email, email_confirmed_at, aud, role, raw_app_meta_data)
select actor_id, actor_id || '@example.test', now(), 'authenticated', 'authenticated', '{"icarus_server_created":true}' from actors;
update public.profiles p set role = case when a.role like 'admin%' then 'admin' else a.role end from actors a where p.id = a.actor_id;
insert into auth.sessions(id, user_id, created_at, updated_at, aal)
select session_id, actor_id, now(), now(), (case when role = 'admin_aal1' then 'aal1' else 'aal2' end)::auth.aal_level from actors;
insert into public.app_sessions(id, user_id, expires_at) select session_id, actor_id, now() + interval '1 hour' from actors;
insert into auth.mfa_factors(id, user_id, friendly_name, factor_type, status, created_at, updated_at)
select gen_random_uuid(), actor_id, 'Demonstração', 'totp', 'verified', now(), now() from actors where role like 'admin%';

-- A Edge chama com a service role e repassa a sessão do navegador nos cabeçalhos.
create function pg_temp.service(actor_role text) returns void language sql as $$
 select set_config('request.headers', jsonb_build_object('x-icarus-session-id', session_id, 'x-icarus-aal', case when role = 'admin_aal1' then 'aal1' else 'aal2' end)::text, true)
 from actors where role = actor_role
$$;
create function pg_temp.id(actor_role text) returns uuid language sql as $$ select actor_id from actors where role = actor_role $$;
-- A personalização salva primeiro, com as mudanças de cada caso por cima.
create function pg_temp.screen(patch jsonb default '{}') returns jsonb language sql as $$
 select jsonb_build_object('layout', 'floating', 'flipped', true, 'title', 'Venda mais', 'description', E'Linha 1\nLinha 2', 'text_color', 'black',
  'background', 'grid', 'background_path', null, 'logo_path', null) || patch
$$;
create function pg_temp.commit(patch jsonb default '{}', ratio double precision default null) returns jsonb language sql as $$
 select public.app_access_screen_commit(pg_temp.id('admin'), pg_temp.screen(patch), ratio)
$$;
create function pg_temp.commit_sql(patch jsonb, ratio double precision default null) returns text language sql as $$
 select format('select pg_temp.commit(%L, %L)', patch, ratio)
$$;
create function pg_temp.audits() returns bigint language sql as $$
 select count(*) from public.audit_events where action = 'save' and target_type = 'access_screen'
$$;
create function pg_temp.stored() returns app_private.installation_brand language sql as $$
 select * from app_private.installation_brand where singleton
$$;
create function pg_temp.path(kind text, ext text) returns text language sql as $$ select 'access/' || kind || '-' || gen_random_uuid() || '.' || ext $$;

-- Com perfis, a instalação já existia e mantém o Clássico até o admin salvar.
select pg_temp.ok(app_private.access_screen_initial_layout() = 'classic', 'com perfis, a atualização escolhe o Clássico');
select pg_temp.ok((select access_layout = 'split' and not access_flipped and access_title = '' and access_description = ''
 and access_text_color = 'white' and access_background = 'default' and access_background_path is null
 and access_logo_path is null and access_logo_ratio is null from pg_temp.stored()), 'instalação limpa nasce na tela dividida com os padrões');
select pg_temp.denied($q$update app_private.installation_brand set access_background = 'image'$q$, '23514', 'fundo imagem exige caminho na tabela');
select pg_temp.denied($q$update app_private.installation_brand set access_logo_path = 'access/logo-00000000-0000-4000-8000-000000000000.png'$q$, '23514', 'logo exige proporção na tabela');
select pg_temp.denied($q$update app_private.installation_brand set access_background = 'image', access_background_path = 'access/background-00000000-0000-4000-8000-000000000000.gif'$q$, '23514', 'coluna do fundo recusa formato fora da lista');

-- Permissões.
select pg_temp.ok(not has_function_privilege(r, 'public.app_access_screen_commit(uuid,jsonb,double precision)', 'execute')
 and not has_function_privilege(r, 'public.app_brand_asset_begin(uuid,text,text)', 'execute'), 'commit e begin fechados para ' || r)
from unnest(array['anon', 'authenticated']) r;
select pg_temp.ok(has_function_privilege('service_role', 'public.app_access_screen_commit(uuid,jsonb,double precision)', 'execute')
 and has_function_privilege('service_role', 'public.app_brand_asset_begin(uuid,text,text)', 'execute'), 'Edge executa commit e begin');
select pg_temp.ok(not has_function_privilege(r, 'app_private.access_screen_json()', 'execute'), 'JSON da tela de acesso fechado para ' || r)
from unnest(array['anon', 'authenticated', 'service_role']) r;
select pg_temp.ok(not has_function_privilege(r, 'app_private.access_screen_initial_layout()', 'execute'), 'escolha do layout inicial fechada para ' || r)
from unnest(array['anon', 'authenticated', 'service_role']) r;
select pg_temp.ok(has_function_privilege('anon', 'public.app_public_context(text)', 'execute')
 and obj_description('public.app_public_context(text)'::regprocedure, 'pg_proc') like 'anon-ok:%'
 and not has_function_privilege('anon', 'public.app_admin_audit(text,integer)', 'execute')
 and has_function_privilege('authenticated', 'public.app_admin_audit(text,integer)', 'execute')
 and not has_function_privilege('service_role', 'public.app_admin_audit(text,integer)', 'execute'), 'funções recriadas com os mesmos grants');

set local role anon;
select pg_temp.ok((select array_agg(k order by k) from jsonb_object_keys(public.app_public_context()->'access_screen') k)
 = array['background', 'background_path', 'description', 'flipped', 'layout', 'logo_path', 'logo_ratio', 'text_color', 'title'], 'contexto público com as nove chaves da tela de acesso');
select pg_temp.ok(public.app_public_context()->'access_screen' = '{"layout":"split","flipped":false,"title":"","description":"","text_color":"white","background":"default","background_path":null,"logo_path":null,"logo_ratio":null}',
 'contexto público com os padrões');
select pg_temp.ok((select array_agg(k order by k) from jsonb_object_keys(public.app_public_context()) k)
 = array['access_screen', 'brand_color', 'icon', 'legal_ready', 'legal_versions', 'logo_dark', 'logo_dark_ratio', 'logo_light', 'logo_light_ratio',
  'modules', 'name', 'onboarding_questions', 'plans', 'portal_enabled', 'registration_enabled', 'shelf_name'], 'chaves de topo da 2.17.0 mais access_screen e shelf_name');
reset role;

-- Caminhos gerados no servidor.
set local role service_role;
select pg_temp.service('admin');
select pg_temp.ok(public.app_brand_asset_begin(pg_temp.id('admin'), 'access_logo', 'image/svg+xml') ~ '^access/logo-[0-9a-f-]{36}\.svg$', 'logo da tela de acesso em SVG');
select pg_temp.ok(public.app_brand_asset_begin(pg_temp.id('admin'), 'access_logo', 'image/webp') ~ '^access/logo-[0-9a-f-]{36}\.webp$', 'logo da tela de acesso em WebP');
select pg_temp.ok(public.app_brand_asset_begin(pg_temp.id('admin'), 'access_background', 'image/jpeg') ~ '^access/background-[0-9a-f-]{36}\.jpg$', 'fundo em JPEG termina em .jpg');
select pg_temp.ok(public.app_brand_asset_begin(pg_temp.id('admin'), 'access_background', 'image/png') ~ '^access/background-[0-9a-f-]{36}\.png$', 'fundo em PNG');
select pg_temp.refused(format('select public.app_brand_asset_begin(%L, %L, %L)', pg_temp.id('admin'), 'access_background', 'image/svg+xml'), 'Formato de imagem não permitido.', 'fundo em SVG recusado');
select pg_temp.refused(format('select public.app_brand_asset_begin(%L, %L, %L)', pg_temp.id('admin'), 'access_logo', 'image/jpeg'), 'Formato de imagem não permitido.', 'logo em JPEG recusada');
select pg_temp.ok(public.app_brand_asset_begin(pg_temp.id('admin'), 'light', 'image/png') ~ '^logo/light-[0-9a-f-]{36}\.png$', 'logo de Plataforma e marca continua igual');
reset role;
delete from public.rate_limits where actor_id = pg_temp.id('admin') and bucket = 'brand-asset';

-- Textos, layout e fundos prontos.
set local role service_role;
select pg_temp.service('admin');
select pg_temp.ok(public.app_access_screen_commit(pg_temp.id('admin'), jsonb_build_object('layout', 'floating', 'flipped', true, 'title', '  Venda mais  ',
  'description', E'Linha 1\nLinha 2', 'text_color', 'black', 'background', 'grid', 'background_path', null, 'logo_path', null))
 = jsonb_build_object('access_screen', jsonb_build_object('layout', 'floating', 'flipped', true, 'title', 'Venda mais', 'description', E'Linha 1\nLinha 2',
  'text_color', 'black', 'background', 'grid', 'background_path', null, 'logo_path', null, 'logo_ratio', null), 'previous', '[]'::jsonb),
 'salva aparando o título e mantendo a quebra de linha');
reset role;
select pg_temp.ok(pg_temp.audits() = 1, 'salvar audita uma vez');
set local role service_role;
select pg_temp.ok(pg_temp.commit(jsonb_build_object('title', U&'\0009\00A0Venda mais\000D\000A\3000', 'description', E'\n Linha 1\nLinha 2\t'))->'access_screen'
 = pg_temp.commit()->'access_screen', 'apara espaços, tabulação e quebras de linha só nas pontas');
reset role;
select pg_temp.ok(pg_temp.audits() = 1, 'repetir a mesma personalização não audita');
set local role anon;
select pg_temp.ok(public.app_public_context()->'access_screen' @> '{"layout":"floating","flipped":true,"title":"Venda mais","text_color":"black","background":"grid"}', 'contexto público traz o que foi salvo');
reset role;

set local role service_role;
select pg_temp.service('admin');
select pg_temp.refused(pg_temp.commit_sql('{"layout":"wide"}'), 'Escolha um dos layouts da tela de acesso.', 'layout fora da lista');
select pg_temp.refused(pg_temp.commit_sql('{"layout":null}'), 'Escolha um dos layouts da tela de acesso.', 'layout nulo');
select pg_temp.refused(pg_temp.commit_sql('{"text_color":"blue"}'), 'Escolha preto ou branco para o título e a descrição.', 'cor do texto fora da lista');
select pg_temp.refused(pg_temp.commit_sql('{"background":"stars"}'), 'Escolha um dos planos de fundo.', 'fundo fora da lista');
select pg_temp.refused(pg_temp.commit_sql(jsonb_build_object('title', repeat('á', 101))), 'O título de destaque tem até 100 caracteres.', 'título com 101 caracteres');
select pg_temp.refused(pg_temp.commit_sql(jsonb_build_object('description', repeat('x', 301))), 'A descrição tem até 300 caracteres.', 'descrição com 301 caracteres');
select pg_temp.refused(pg_temp.commit_sql('{"flipped":"sim"}'), 'Personalização da tela de acesso inválida.', 'inverter que não é booleano');
select pg_temp.refused(pg_temp.commit_sql('{"title":5}'), 'Personalização da tela de acesso inválida.', 'título que não é texto');
select pg_temp.refused(pg_temp.commit_sql('{"description":null}'), 'Personalização da tela de acesso inválida.', 'descrição nula');
select pg_temp.refused(pg_temp.commit_sql('{"background_path":5}'), 'Personalização da tela de acesso inválida.', 'caminho do fundo que não é texto');
select pg_temp.refused(pg_temp.commit_sql('{"logo_path":true}'), 'Personalização da tela de acesso inválida.', 'caminho da logo que não é texto');
select pg_temp.refused(format('select public.app_access_screen_commit(%L, %L)', pg_temp.id('admin'), pg_temp.screen() - 'logo_path'), 'Personalização da tela de acesso inválida.', 'falta uma das oito chaves');
select pg_temp.refused(pg_temp.commit_sql('{"extra":1}'), 'Campos não permitidos.', 'chave extra');
select pg_temp.refused(format('select public.app_access_screen_commit(%L, %L)', pg_temp.id('admin'), '[]'), 'Campos não permitidos.', 'personalização que não é objeto');
select pg_temp.refused(pg_temp.commit_sql('{"background":"image"}'), 'Envie a imagem do plano de fundo.', 'imagem sem caminho');
select pg_temp.refused(pg_temp.commit_sql(jsonb_build_object('layout', 'modern', 'title', repeat('x', 101))), 'O título de destaque tem até 100 caracteres.', 'recusa com layout novo');
reset role;
select pg_temp.ok((select access_layout = 'floating' and access_title = 'Venda mais' from pg_temp.stored()), 'recusa não muda nenhum campo');
select pg_temp.ok(pg_temp.audits() = 1, 'recusas não auditam');
set local role service_role;
select pg_temp.ok(pg_temp.commit(jsonb_build_object('title', '  ' || repeat('á', 100) || '  '))->'access_screen'->>'title' = repeat('á', 100), 'título com 100 pontos de código depois de aparado');
select pg_temp.ok(pg_temp.commit(jsonb_build_object('description', repeat('😀', 300)))->'access_screen'->>'description' = repeat('😀', 300), 'descrição conta pontos de código');
select pg_temp.ok(pg_temp.commit(jsonb_build_object('title', '', 'description', ''))->'access_screen' @> '{"title":"","description":""}', 'textos vazios somem da tela');
select pg_temp.ok(pg_temp.commit()->'access_screen' @> '{"title":"Venda mais"}', 'volta à personalização de base');
reset role;
select pg_temp.ok(pg_temp.audits() = 5, 'cada mudança audita uma vez');

-- Imagem de fundo.
create temporary table files as select pg_temp.path('background', 'webp') bg1, pg_temp.path('background', 'jpg') bg2, pg_temp.path('background', 'png') bg3,
 'logo/light-' || gen_random_uuid() || '.png' foreign_logo, pg_temp.path('logo', 'png') logo1, pg_temp.path('logo', 'svg') fake_svg, pg_temp.path('logo', 'svg') logo2;
grant select on files to service_role;
insert into storage.objects(bucket_id, name, metadata) select 'icarus-brand', foreign_logo, '{"size":2048,"mimetype":"image/png"}' from files;

set local role service_role;
select pg_temp.service('admin');
select pg_temp.refused(pg_temp.commit_sql(jsonb_build_object('background', 'image', 'background_path', (select bg1 from files))), 'Imagem indisponível. Envie o arquivo novamente.', 'fundo fora do Storage');
reset role;
insert into storage.objects(bucket_id, name, metadata) select 'icarus-brand', bg1, '{"size":2048,"mimetype":"image/webp"}' from files;
set local role service_role;
select pg_temp.ok(pg_temp.commit(jsonb_build_object('background', 'image', 'background_path', (select bg1 from files)))
 = jsonb_build_object('access_screen', pg_temp.screen(jsonb_build_object('background', 'image', 'background_path', (select bg1 from files), 'logo_ratio', null)), 'previous', '[]'::jsonb),
 'fundo enviado grava com imagem');
select pg_temp.ok(pg_temp.commit(jsonb_build_object('background_path', (select bg1 from files)))
 = jsonb_build_object('access_screen', pg_temp.screen('{"logo_ratio":null}'), 'previous', jsonb_build_array((select bg1 from files))),
 'fundo pronto grava o caminho nulo e devolve o anterior');
select pg_temp.refused(pg_temp.commit_sql(jsonb_build_object('background', 'image', 'background_path', (select foreign_logo from files))), 'Imagem indisponível. Envie o arquivo novamente.', 'logo de Plataforma e marca não vale como fundo');
select pg_temp.refused(pg_temp.commit_sql(jsonb_build_object('background', 'image', 'background_path', '../icarus-private/' || (select bg1 from files))), 'Imagem indisponível. Envie o arquivo novamente.', 'caminho com travessia');
reset role;

-- Painel desatualizado: outra sessão trocou o fundo e o arquivo antigo saiu do Storage.
insert into storage.objects(bucket_id, name, metadata) select 'icarus-brand', unnest(array[bg2, bg3]), '{"size":2048,"mimetype":"image/jpeg"}' from files;
set local role service_role;
select pg_temp.ok(pg_temp.commit(jsonb_build_object('background', 'image', 'background_path', (select bg2 from files)))->'access_screen'->>'background_path' = (select bg2 from files), 'fundo JPEG grava');
select pg_temp.ok(pg_temp.commit(jsonb_build_object('background', 'image', 'background_path', (select bg3 from files)))->'previous' = jsonb_build_array((select bg2 from files)), 'troca de fundo devolve o anterior');
reset role;
select set_config('storage.allow_delete_query', 'true', true);
delete from storage.objects where bucket_id = 'icarus-brand' and name = (select bg2 from files);
set local role service_role;
select pg_temp.refused(pg_temp.commit_sql(jsonb_build_object('background', 'image', 'background_path', (select bg2 from files))), 'Imagem indisponível. Envie o arquivo novamente.', 'painel desatualizado recusa o fundo apagado');
reset role;
select pg_temp.ok((select access_background = 'image' and access_background_path = (select bg3 from files) from pg_temp.stored()), 'fundo de outra sessão continua gravado');

-- Logo exclusiva.
insert into storage.objects(bucket_id, name, metadata) select 'icarus-brand', logo1, '{"size":2048,"mimetype":"image/png"}' from files;
insert into storage.objects(bucket_id, name, metadata) select 'icarus-brand', fake_svg, '{"size":2048,"mimetype":"image/png"}' from files;
insert into storage.objects(bucket_id, name, metadata) select 'icarus-brand', logo2, '{"size":2048,"mimetype":"image/svg+xml"}' from files;
create function pg_temp.with_bg(patch jsonb) returns jsonb language sql as $$
 select jsonb_build_object('background', 'image', 'background_path', (select bg3 from files)) || patch
$$;
set local role service_role;
select pg_temp.refused(pg_temp.commit_sql(pg_temp.with_bg(jsonb_build_object('logo_path', (select logo1 from files)))), 'Proporção da imagem inválida.', 'logo nova sem proporção');
select pg_temp.refused(pg_temp.commit_sql(pg_temp.with_bg(jsonb_build_object('logo_path', (select logo1 from files))), 5000), 'Proporção da imagem inválida.', 'proporção acima do limite');
select pg_temp.refused(pg_temp.commit_sql(pg_temp.with_bg(jsonb_build_object('logo_path', (select logo1 from files))), 'NaN'), 'Proporção da imagem inválida.', 'proporção não finita');
select pg_temp.ok(pg_temp.commit(pg_temp.with_bg(jsonb_build_object('logo_path', (select logo1 from files))), 4)
 = jsonb_build_object('access_screen', pg_temp.screen(pg_temp.with_bg(jsonb_build_object('logo_path', (select logo1 from files), 'logo_ratio', 4))), 'previous', '[]'::jsonb), 'logo com proporção 4');
select pg_temp.ok(pg_temp.commit(pg_temp.with_bg(jsonb_build_object('logo_path', (select logo1 from files))))->'access_screen'->'logo_ratio' = '4', 'mesma logo sem proporção mantém a gravada');
select pg_temp.ok(pg_temp.commit(pg_temp.with_bg(jsonb_build_object('logo_path', (select logo1 from files))), 2)->'access_screen'->'logo_ratio' = '4', 'mesma logo ignora proporção nova');
select pg_temp.refused(pg_temp.commit_sql(pg_temp.with_bg(jsonb_build_object('logo_path', (select fake_svg from files))), 4), 'Imagem indisponível. Envie o arquivo novamente.', 'SVG guardado com outro tipo');
select pg_temp.refused(pg_temp.commit_sql(pg_temp.with_bg(jsonb_build_object('logo_path', (select bg3 from files))), 4), 'Imagem indisponível. Envie o arquivo novamente.', 'fundo não vale como logo');
select pg_temp.ok(pg_temp.commit(pg_temp.with_bg(jsonb_build_object('logo_path', (select logo2 from files))), 3.125)
 = jsonb_build_object('access_screen', pg_temp.screen(pg_temp.with_bg(jsonb_build_object('logo_path', (select logo2 from files), 'logo_ratio', 3.125))), 'previous', jsonb_build_array((select logo1 from files))), 'troca de logo devolve a anterior');
select pg_temp.ok(pg_temp.commit(pg_temp.with_bg('{"logo_path":null}'), 4)
 = jsonb_build_object('access_screen', pg_temp.screen(pg_temp.with_bg('{"logo_ratio":null}')), 'previous', jsonb_build_array((select logo2 from files))), 'remover a logo zera a proporção e devolve o caminho');
select pg_temp.ok(pg_temp.commit(pg_temp.with_bg(jsonb_build_object('logo_path', (select logo1 from files))), 4)->'previous' = '[]', 'logo de volta');
select pg_temp.ok((select jsonb_array_length(p) = 2 and p @> jsonb_build_array((select bg3 from files), (select logo1 from files)) from (select pg_temp.commit()->'previous' p) x), 'trocar fundo e logo juntos devolve os dois');
reset role;
select pg_temp.ok((select access_background = 'grid' and access_background_path is null and access_logo_path is null and access_logo_ratio is null from pg_temp.stored()), 'personalização de base gravada');
select pg_temp.ok(pg_temp.audits() = 14, 'uma auditoria por mudança efetiva');

-- Papéis.
set local role service_role;
do $$
declare actor_role text;
begin
 foreach actor_role in array array['member', 'instructor', 'admin_aal1'] loop
  perform pg_temp.service(actor_role);
  perform pg_temp.denied(format('select public.app_access_screen_commit(%L, %L)', pg_temp.id(actor_role), pg_temp.screen('{"layout":"modern"}')), 'P0001', actor_role || ' não salva');
 end loop;
end $$;
select pg_temp.service('member');
select pg_temp.denied(format('select public.app_access_screen_commit(%L, %L)', pg_temp.id('admin'), pg_temp.screen('{"layout":"modern"}')), 'P0001', 'sessão de outra pessoa não vale para o admin');
reset role;
select pg_temp.ok((select access_layout = 'floating' from pg_temp.stored()), 'recusas de papel não mudam nada');
set local role anon;
select pg_temp.refused(format('select public.app_access_screen_commit(%L, %L)', pg_temp.id('admin'), pg_temp.screen()), 'permission denied for function app_access_screen_commit', 'anônimo não executa o commit');
reset role;
select set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.id('admin'), 'role', 'authenticated', 'aal', 'aal2', 'session_id', (select session_id from actors where role = 'admin'))::text, true);
set local role authenticated;
select pg_temp.refused(format('select public.app_access_screen_commit(%L, %L)', pg_temp.id('admin'), pg_temp.screen()), 'permission denied for function app_access_screen_commit', 'admin no navegador não executa o commit');

-- Auditoria do painel.
select pg_temp.ok((select count(*) = 14 and bool_and(e->>'target_type' = 'access_screen' and e->>'target_label' = 'Tela de acesso' and e->>'action_label' = 'Salvamento')
 from jsonb_array_elements(public.app_admin_audit('Tela de acesso')->'items') e), 'auditoria lista a tela de acesso com o rótulo');
reset role;

select count(*) as access_screen_assertions from access_screen_checks;
rollback;
