\set ON_ERROR_STOP on
begin;

create temporary table portal_public_checks(name text primary key);
grant insert on portal_public_checks to anon,authenticated,service_role;
create function pg_temp.ok(condition boolean, label text) returns void language plpgsql as $$
begin
 if condition is distinct from true then raise exception 'FAIL: %', label; end if;
 insert into portal_public_checks values(label);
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
create function pg_temp.id(n integer) returns uuid language sql immutable as $$
 select ('b1a70002-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid
$$;
create function pg_temp.keys(item jsonb) returns text[] language sql immutable as $$
 select coalesce(array_agg(k order by k),'{}') from jsonb_object_keys(item) k
$$;
-- Todos os itens da lista com exatamente estas chaves (e a lista não vazia).
create function pg_temp.all_keys(list jsonb, expected text[]) returns boolean language sql immutable as $$
 select jsonb_array_length(list)>0 and not exists(select 1 from jsonb_array_elements(list) x where pg_temp.keys(x)<>expected)
$$;
create function pg_temp.slugs(list jsonb) returns text[] language sql immutable as $$
 select coalesce(array_agg(x->>'slug' order by n),'{}') from jsonb_array_elements(list) with ordinality i(x,n)
$$;
create function pg_temp.lesson_ids(course jsonb) returns uuid[] language sql immutable as $$
 select coalesce(array_agg((l.x->>'id')::uuid order by m.n,s.n,l.n),'{}')
 from jsonb_array_elements(course->'modules') with ordinality m(x,n)
 cross join lateral jsonb_array_elements(m.x->'sections') with ordinality s(x,n)
 cross join lateral jsonb_array_elements(s.x->'lessons') with ordinality l(x,n)
$$;
create function pg_temp.card(list jsonb, slug text) returns jsonb language sql immutable as $$
 select x from jsonb_array_elements(list) x where x->>'slug'=slug
$$;
-- Quantas chamadas do limite passam antes da primeira recusa.
create function pg_temp.throttled(ip text, times integer) returns integer language plpgsql as $$
declare done integer:=0;
begin
 for i in 1..times loop
  begin perform public.app_portal_media_throttle(ip); done:=done+1;
  exception when sqlstate 'P0001' then return done;
  end;
 end loop;
 return done;
end $$;

-- Grants: as quatro do visitante para anon e authenticated; as três de serviço só para service_role.
select pg_temp.ok(not exists(select 1 from unnest(array['public.app_portal_catalog(text,integer,text)','public.app_portal_course(text)',
  'public.app_portal_lesson(uuid)','public.app_portal_sitemap()']) f
 where not has_function_privilege('anon',f::regprocedure,'execute') or not has_function_privilege('authenticated',f::regprocedure,'execute')
  or obj_description(f::regprocedure,'pg_proc') not like 'anon-ok: %'),'anon e authenticated executam as quatro do visitante, com anon-ok');
select pg_temp.ok(not exists(select 1 from unnest(array['public.app_portal_cover(text,uuid)','public.app_portal_media(uuid)','public.app_portal_media_throttle(text)']) f
 where has_function_privilege('anon',f::regprocedure,'execute') or has_function_privilege('authenticated',f::regprocedure,'execute')
  or has_function_privilege('public',f::regprocedure,'execute') or not has_function_privilege('service_role',f::regprocedure,'execute')),
 'as três de serviço só para service_role');
select pg_temp.ok(not exists(select 1 from unnest(array['app_private.plain_text(text,integer)','app_private.portal_course(uuid)',
  'app_private.portal_preview(uuid)','app_private.portal_card(uuid)','app_private.course_testimonials(uuid,uuid)',
  'app_private.course_rating(uuid,uuid)','app_private.unlock_plans(uuid,boolean,text,uuid[])']) f
 cross join unnest(array['public','anon','authenticated','service_role']) r where has_function_privilege(r,f::regprocedure,'execute')),
 'auxiliares do portal sem execução direta por nenhum papel da API');
select pg_temp.ok(not exists(select 1 from pg_proc where proname like 'app_portal%' and pronamespace='public'::regnamespace
 and not (prosecdef and proconfig=array['search_path=""'])) and (select count(*) from pg_proc where proname like 'app_portal%' and pronamespace='public'::regnamespace)=8,
 'oito funções do portal, todas security definer com search_path vazio');
select pg_temp.ok((select provolatile='v' from pg_proc where oid='public.app_course_testimonials(uuid)'::regprocedure)
 and (select provolatile='s' from pg_proc where oid='app_private.course_rating(uuid,uuid)'::regprocedure)
 and (select provolatile='i' from pg_proc where oid='app_private.plain_text(text,integer)'::regprocedure),
 'depoimentos do membro voláteis, média estável e texto puro imutável');

-- Texto puro do resumo.
select pg_temp.ok(app_private.plain_text('<p>A &amp; B</p><p>C</p>',160)='A & B C','tags viram espaço, entidades decodificadas e espaços juntos');
select pg_temp.ok(app_private.plain_text('&lt;b&gt; &quot;x&quot; &#39;y&#39;&nbsp;z &amp;lt;',160)='<b> "x" ''y'' z &lt;','entidades decodificadas uma vez só');
select pg_temp.ok(char_length(app_private.plain_text(repeat('a',200),160))=160 and app_private.plain_text(repeat('a',200),160) like '%a…',
 'texto de 200 caracteres sai com 160, terminando em reticências');
select pg_temp.ok(app_private.plain_text(repeat('a',160),160)=repeat('a',160),'texto com o limite exato fica inteiro');

-- 1 a 5 alunos, 6 aluna da demonstração, 7 admin dono dos envios.
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
 select pg_temp.id(n),'portal-public-'||n||'@example.test',now(),'{"icarus_server_created":true}',jsonb_build_object('full_name',name)
 from (values(1,'Ana Paula Souza'),(2,'Bruno'),(3,'Carla de Lima'),(4,'Diego Ramos'),(5,'Elisa Prado'),(6,'Júlia Demo'),(7,'Admin fictício')) v(n,name);
set constraints all immediate;
update public.profiles set demo=true where id=pg_temp.id(6);
update public.profiles set role='admin' where id=pg_temp.id(7);

insert into public.plans(id,name,slug,price_cents,access_months,active,listed,interest_free) values
 (pg_temp.id(11),'Plano ativo fictício','portal-ativo',19700,12,true,true,true),
 (pg_temp.id(12),'Plano inativo fictício','portal-inativo',9700,12,false,true,false),
 (pg_temp.id(13),'Plano gratuito fictício','portal-gratis',0,12,true,true,false),
 (pg_temp.id(14),'Plano fora da lista fictício','portal-fora-lista',4700,6,true,false,false);

insert into public.courses(id,slug,title,description,status,access_mode,plan_ids,cover_url,created_at) values
 (pg_temp.id(20),'portal-curso','Curso do portal','<p>Aprenda &amp; pratique</p>','published','plans',array[pg_temp.id(11),pg_temp.id(12),pg_temp.id(13)],
  'course-cover/'||pg_temp.id(20)||'/'||pg_temp.id(90)||'.png',now()-interval '3 days'),
 (pg_temp.id(21),'portal-assinatura','Assinatura do portal','','published','subscribers',array[pg_temp.id(11)],
  'course-cover/'||pg_temp.id(21)||'/'||pg_temp.id(91)||'.png',now()-interval '2 days'),
 (pg_temp.id(22),'portal-avulso','Avulso do portal','<p>Curso avulso</p>','published','plans',array[pg_temp.id(14)],null,now()-interval '1 day'),
 (pg_temp.id(23),'portal-rascunho','Rascunho do portal','','draft','members','{}',null,now()),
 (pg_temp.id(24),'portal-arquivado','Arquivado do portal','','archived','members','{}',null,now()),
 (pg_temp.id(25),'portal-escondido','Escondido do portal','','published','members','{}',
  'course-cover/'||pg_temp.id(25)||'/'||pg_temp.id(92)||'.png',now());
update public.courses set portal_hidden=true where id=pg_temp.id(25);
insert into public.uploads(id,actor_id,kind,resource_id,course_id,lesson_id,path,file_name,content_type,size_bytes,state) values
 (pg_temp.id(90),pg_temp.id(7),'course-cover',pg_temp.id(20),pg_temp.id(20),null,'course-cover/'||pg_temp.id(20)||'/'||pg_temp.id(90)||'.png','capa.png','image/png',100,'ready'),
 (pg_temp.id(91),pg_temp.id(7),'course-cover',pg_temp.id(21),pg_temp.id(21),null,'course-cover/'||pg_temp.id(21)||'/'||pg_temp.id(91)||'.png','capa.png','image/png',100,'pending'),
 (pg_temp.id(92),pg_temp.id(7),'course-cover',pg_temp.id(25),pg_temp.id(25),null,'course-cover/'||pg_temp.id(25)||'/'||pg_temp.id(92)||'.png','capa.png','image/png',100,'ready');

insert into public.modules(id,course_id,slug,title,order_index,status) values
 (pg_temp.id(30),pg_temp.id(20),'modulo-um','Módulo um',0,'published'),
 (pg_temp.id(31),pg_temp.id(20),'modulo-rascunho','Módulo rascunho',1,'draft'),
 (pg_temp.id(35),pg_temp.id(25),'modulo-escondido','Módulo escondido',0,'published');
insert into public.sections(id,module_id,title,order_index,status) values
 (pg_temp.id(40),pg_temp.id(30),'Seção aberta',0,'published'),
 (pg_temp.id(41),pg_temp.id(30),'Seção rascunho',1,'draft'),
 (pg_temp.id(42),pg_temp.id(31),'Seção do módulo rascunho',0,'published'),
 (pg_temp.id(45),pg_temp.id(35),'Seção escondida',0,'published');
insert into public.lessons(id,section_id,slug,title,body,type,duration_seconds,video_id,storage_path,is_preview,order_index,status) values
 (pg_temp.id(50),pg_temp.id(40),'previa-video','Prévia em vídeo','Corpo da prévia','video',100,'dQw4w9WgXcQ',null,true,0,'published'),
 (pg_temp.id(51),pg_temp.id(40),'aula-fechada','Aula fechada','CONTEUDO_FECHADO','text',200,null,null,false,1,'published'),
 (pg_temp.id(52),pg_temp.id(40),'aula-rascunho','Aula rascunho','Corpo do rascunho','text',999,null,null,true,2,'draft'),
 (pg_temp.id(53),pg_temp.id(40),'previa-audio','Prévia em áudio','','audio',50,null,'lesson/'||pg_temp.id(53)||'/'||pg_temp.id(93)||'.mp3',true,3,'published'),
 (pg_temp.id(57),pg_temp.id(40),'previa-texto','Prévia em texto','Texto da prévia','text',30,null,null,true,4,'published'),
 (pg_temp.id(58),pg_temp.id(40),'previa-pendente','Prévia pendente','','video',40,null,'lesson/'||pg_temp.id(58)||'/'||pg_temp.id(94)||'.mp4',true,5,'published'),
 (pg_temp.id(54),pg_temp.id(41),'previa-secao-rascunho','Prévia em seção rascunho','','text',10,null,null,true,0,'published'),
 (pg_temp.id(55),pg_temp.id(42),'previa-modulo-rascunho','Prévia em módulo rascunho','','text',10,null,null,true,0,'published'),
 (pg_temp.id(56),pg_temp.id(45),'previa-escondida','Prévia escondida','','text',10,null,null,true,0,'published');
insert into public.uploads(id,actor_id,kind,resource_id,course_id,lesson_id,path,file_name,content_type,size_bytes,state) values
 (pg_temp.id(93),pg_temp.id(7),'lesson',pg_temp.id(53),null,pg_temp.id(53),'lesson/'||pg_temp.id(53)||'/'||pg_temp.id(93)||'.mp3','audio.mp3','audio/mpeg',100,'ready'),
 (pg_temp.id(94),pg_temp.id(7),'lesson',pg_temp.id(58),null,pg_temp.id(58),'lesson/'||pg_temp.id(58)||'/'||pg_temp.id(94)||'.mp4','video.mp4','video/mp4',100,'pending');

-- Quatro avaliações de alunos e uma da demonstração; Ana e a aluna da demonstração marcadas como depoimento.
insert into public.ratings(user_id,course_id,stars,comment,featured) values
 (pg_temp.id(1),pg_temp.id(20),5,'Curso muito bom.',true),(pg_temp.id(2),pg_temp.id(20),5,'Aprendi bastante.',false),
 (pg_temp.id(3),pg_temp.id(20),4,'',false),(pg_temp.id(4),pg_temp.id(20),4,'',false),(pg_temp.id(6),pg_temp.id(20),1,'Da demonstração.',true);

-- Portal desligado (o padrão): nada responde ao visitante.
set local role anon;
select pg_temp.refused('select public.app_portal_catalog()','Portal indisponível.','catálogo recusa com o portal desligado');
select pg_temp.refused($q$select public.app_portal_catalog(p_sort=>'progress')$q$,'Portal indisponível.','portal desligado recusa antes da validação');
select pg_temp.refused($q$select public.app_portal_course('portal-curso')$q$,'Portal indisponível.','curso recusa com o portal desligado');
select pg_temp.refused(format('select public.app_portal_lesson(%L)',pg_temp.id(50)),'Portal indisponível.','aula recusa com o portal desligado');
select pg_temp.refused('select public.app_portal_sitemap()','Portal indisponível.','sitemap recusa com o portal desligado');
select pg_temp.refused(format($q$select public.app_portal_cover('portal-curso',%L)$q$,pg_temp.id(90)),'permission denied for function app_portal_cover','anon não lê a capa');
select pg_temp.refused(format('select public.app_portal_media(%L)',pg_temp.id(50)),'permission denied for function app_portal_media','anon não pede mídia');
select pg_temp.refused($q$select public.app_portal_media_throttle('203.0.113.7')$q$,'permission denied for function app_portal_media_throttle','anon não mexe no limite');
reset role;
set local role service_role;
select pg_temp.refused(format('select public.app_portal_media(%L)',pg_temp.id(50)),'Portal indisponível.','mídia recusa com o portal desligado');
select pg_temp.ok(public.app_portal_cover('portal-curso',pg_temp.id(90)) is null,'capa nula com o portal desligado');
reset role;

update app_private.installation_brand set portal_enabled=true,portal_title='Cursos abertos',portal_subtitle='Frase fictícia do topo' where singleton;

-- Catálogo.
set local role anon;
select public.app_portal_catalog() as catalog \gset
select pg_temp.ok(pg_temp.keys(:'catalog')=array['items','page','page_size','subtitle','title','total'],'catálogo com as chaves do topo');
select pg_temp.ok(pg_temp.all_keys(:'catalog'::jsonb->'items',array['cover_focus','cover_id','duration_seconds','lesson_count','module_count','rating','slug','summary','title']),
 'cartão com as chaves de PortalCard');
select pg_temp.ok(pg_temp.slugs(:'catalog'::jsonb->'items')=array['portal-avulso','portal-assinatura','portal-curso']
 and :'catalog'::jsonb @> '{"title":"Cursos abertos","subtitle":"Frase fictícia do topo","total":3,"page":1,"page_size":20}',
 'só publicados sem portal_hidden, dos mais recentes, com o topo do catálogo');
select pg_temp.ok(pg_temp.card(:'catalog'::jsonb->'items','portal-curso')=jsonb_build_object('slug','portal-curso','title','Curso do portal',
 'summary','Aprenda & pratique','cover_id',pg_temp.id(90),'cover_focus','50% 50%','module_count',1,'lesson_count',5,'duration_seconds',420,'rating',null),
 'cartão com resumo em texto puro, capa pronta e só o que está publicado');
select pg_temp.ok(pg_temp.card(:'catalog'::jsonb->'items','portal-assinatura')->'cover_id'='null'
 and pg_temp.card(:'catalog'::jsonb->'items','portal-avulso')->'cover_id'='null','capa com envio pendente ou sem capa dá cover_id nulo');
select pg_temp.ok(pg_temp.slugs(public.app_portal_catalog(p_sort=>'title')->'items')=array['portal-assinatura','portal-avulso','portal-curso'],'ordem alfabética');
select pg_temp.ok(pg_temp.slugs(public.app_portal_catalog(p_sort=>'duration')->'items')=array['portal-curso','portal-assinatura','portal-avulso'],
 'carga horária decrescente, com o título no desempate');
select pg_temp.ok(pg_temp.slugs(public.app_portal_catalog('PRATIQUE')->'items')=array['portal-curso'] and (public.app_portal_catalog('PRATIQUE')->>'total')::int=1
 and pg_temp.slugs(public.app_portal_catalog('avulso')->'items')=array['portal-avulso'],'busca no título e na descrição, sem diferença de maiúsculas');
select pg_temp.ok(public.app_portal_catalog('%')->'items'='[]'::jsonb and public.app_portal_catalog('escondido')->'items'='[]'::jsonb,
 'busca literal e sem curso escondido');
select pg_temp.ok(public.app_portal_catalog(p_page=>2) @> '{"items":[],"total":3,"page":2}','segunda página vazia com o total');
select pg_temp.refused($q$select public.app_portal_catalog(p_sort=>'progress')$q$,'Filtro de cursos inválido.','ordem por progresso recusa');
select pg_temp.refused('select public.app_portal_catalog(p_page=>0)','Filtro de cursos inválido.','página zero recusa');
select pg_temp.refused('select public.app_portal_catalog(null)','Filtro de cursos inválido.','busca nula recusa');
select pg_temp.refused(format('select public.app_portal_catalog(%L)',repeat('a',201)),'Filtro de cursos inválido.','busca longa recusa');

-- Página do curso.
select pg_temp.refused($q$select public.app_portal_course('portal-rascunho')$q$,'Curso indisponível.','rascunho recusa');
select pg_temp.refused($q$select public.app_portal_course('portal-arquivado')$q$,'Curso indisponível.','arquivado recusa');
select pg_temp.refused($q$select public.app_portal_course('portal-escondido')$q$,'Curso indisponível.','escondido recusa');
select pg_temp.refused($q$select public.app_portal_course('nao-existe')$q$,'Curso indisponível.','inexistente recusa');
select pg_temp.refused('select public.app_portal_course(null)','Curso indisponível.','slug nulo recusa');
select public.app_portal_course('portal-curso') as course \gset
select pg_temp.ok(pg_temp.keys(:'course')=array['course','modules','testimonials'],'curso com as chaves do topo');
select pg_temp.ok(pg_temp.keys(:'course'::jsonb->'course')=array['access_mode','cover_focus','cover_id','description','duration_seconds','lesson_count',
 'module_count','rating','slug','summary','title','unlock_plans'],'curso com PortalCard, descrição, regra e planos');
select pg_temp.ok(:'course'::jsonb->'course' @> jsonb_build_object('description','<p>Aprenda &amp; pratique</p>','access_mode','plans','lesson_count',5)
 and (:'course'::jsonb->'course')-'description'-'access_mode'-'unlock_plans'=pg_temp.card(:'catalog'::jsonb->'items','portal-curso'),'o curso traz o mesmo cartão do catálogo');
select pg_temp.ok(pg_temp.slugs(:'course'::jsonb->'modules')=array['modulo-um'] and pg_temp.all_keys(:'course'::jsonb->'modules',array['sections','slug','title']),
 'só o módulo publicado, com slug, título e seções');
select pg_temp.ok(:'course'::jsonb->'modules'->0->'sections'=jsonb_build_array(jsonb_build_object('title','Seção aberta','is_bonus',false,'is_default',false,
 'lessons',:'course'::jsonb->'modules'->0->'sections'->0->'lessons')) and pg_temp.all_keys(:'course'::jsonb->'modules'->0->'sections',array['is_bonus','is_default','lessons','title']),
 'só a seção publicada, com título, bônus, automática e aulas');
select pg_temp.ok(pg_temp.lesson_ids(:'course')=array[pg_temp.id(50),pg_temp.id(51),pg_temp.id(53),pg_temp.id(57),pg_temp.id(58)],'só aulas publicadas, na ordem do currículo');
select pg_temp.ok(pg_temp.all_keys(:'course'::jsonb->'modules'->0->'sections'->0->'lessons',array['duration_seconds','id','preview','title','type'])
 and :'course'::jsonb->'modules'->0->'sections'->0->'lessons'->0=jsonb_build_object('id',pg_temp.id(50),'title','Prévia em vídeo','duration_seconds',100,'type','video','preview',true)
 and :'course'::jsonb->'modules'->0->'sections'->0->'lessons'->1->'preview'='false','aula do currículo com as cinco chaves e a marca de prévia');
select pg_temp.ok(not exists(select 1 from unnest(array['video_id','storage_path','"body"','plan_ids','dQw4w9WgXcQ','CONTEUDO_FECHADO','lesson/',
 'portal-inativo','portal-gratis','portal-fora-lista']) t where strpos(:'course',t)>0),'o curso não vaza mídia, corpo de aula, plan_ids nem plano que não libera');
select pg_temp.ok(:'course'::jsonb->'course'->'unlock_plans'=jsonb_build_array(jsonb_build_object('id',pg_temp.id(11),'slug','portal-ativo','name','Plano ativo fictício',
 'price_cents',19700,'access_months',12,'interest_free',true)),'planos que liberam: só o ativo com preço');
select pg_temp.ok(public.app_portal_course('portal-avulso')->'course'->'unlock_plans'->0->>'slug'='portal-fora-lista'
 and jsonb_array_length(public.app_portal_course('portal-avulso')->'course'->'unlock_plans')=1,'plano fora da lista entra no curso que o tem');
select pg_temp.ok(public.app_portal_course('portal-assinatura')->'course'->'unlock_plans'='[]'::jsonb,'curso por assinatura não lista planos');
select pg_temp.ok(public.app_portal_course('portal-avulso')->'modules'='[]'::jsonb and public.app_portal_course('portal-avulso')->'testimonials'='[]'::jsonb,
 'curso sem módulos nem depoimentos devolve listas vazias');

-- Nota e depoimentos: só alunos fora da demonstração.
select pg_temp.ok(:'course'::jsonb->'course'->'rating'='null','4 avaliações de alunos e uma da demonstração não mostram média');
select pg_temp.ok(:'course'::jsonb->'testimonials'='[{"stars":5,"comment":"Curso muito bom.","name":"Ana S."}]'::jsonb
 and pg_temp.all_keys(:'course'::jsonb->'testimonials',array['comment','name','stars']),'só o depoimento marcado do aluno, com primeiro nome e inicial');
reset role;
insert into public.ratings(user_id,course_id,stars,comment) values(pg_temp.id(5),pg_temp.id(20),5,'');
set local role anon;
select pg_temp.ok(public.app_portal_course('portal-curso')->'course'->'rating'='{"average":4.6,"count":5}'
 and pg_temp.card(public.app_portal_catalog()->'items','portal-curso')->'rating'='{"average":4.6,"count":5}','a 5ª avaliação mostra a média no curso e no cartão');

-- Aula de prévia.
select pg_temp.refused(format('select public.app_portal_lesson(%L)',pg_temp.id(51)),'Aula indisponível.','aula sem prévia recusa');
select pg_temp.refused(format('select public.app_portal_lesson(%L)',pg_temp.id(52)),'Aula indisponível.','prévia em rascunho recusa');
select pg_temp.refused(format('select public.app_portal_lesson(%L)',pg_temp.id(54)),'Aula indisponível.','prévia em seção rascunho recusa');
select pg_temp.refused(format('select public.app_portal_lesson(%L)',pg_temp.id(55)),'Aula indisponível.','prévia em módulo rascunho recusa');
select pg_temp.refused(format('select public.app_portal_lesson(%L)',pg_temp.id(56)),'Aula indisponível.','prévia em curso escondido recusa');
select pg_temp.refused(format('select public.app_portal_lesson(%L)',pg_temp.id(999)),'Aula indisponível.','aula inexistente recusa');
select pg_temp.refused('select public.app_portal_lesson(null)','Aula indisponível.','aula nula recusa');
select public.app_portal_lesson(pg_temp.id(50)) as lesson \gset
select pg_temp.ok(pg_temp.keys(:'lesson')=array['course','lesson','module'] and pg_temp.keys(:'lesson'::jsonb->'lesson')=array['body','duration_seconds','has_media','id','title','type']
 and pg_temp.keys(:'lesson'::jsonb->'course')=array['slug','title'] and pg_temp.keys(:'lesson'::jsonb->'module')=array['slug','title'],'aula de prévia com as chaves previstas');
select pg_temp.ok(:'lesson'::jsonb=jsonb_build_object('lesson',jsonb_build_object('id',pg_temp.id(50),'title','Prévia em vídeo','body','Corpo da prévia','type','video',
 'duration_seconds',100,'has_media',true),'course',jsonb_build_object('slug','portal-curso','title','Curso do portal'),'module',jsonb_build_object('slug','modulo-um','title','Módulo um')),
 'aula de prévia com corpo, curso e módulo');
select pg_temp.ok((public.app_portal_lesson(pg_temp.id(53))->'lesson'->>'has_media')::boolean and not (public.app_portal_lesson(pg_temp.id(57))->'lesson'->>'has_media')::boolean
 and not (public.app_portal_lesson(pg_temp.id(58))->'lesson'->>'has_media')::boolean,'mídia só com vídeo ou arquivo pronto, nunca em aula de texto');

-- Sitemap.
select public.app_portal_sitemap() as sitemap \gset
select pg_temp.ok(pg_temp.keys(:'sitemap')=array['courses','shelf'] and pg_temp.slugs(:'sitemap'::jsonb->'courses')=array['portal-avulso','portal-assinatura','portal-curso']
 and pg_temp.all_keys(:'sitemap'::jsonb->'courses',array['previews','slug']),'sitemap só com cursos públicos, dos mais recentes');
select pg_temp.ok(pg_temp.card(:'sitemap'::jsonb->'courses','portal-curso')->'previews'=jsonb_build_array(
 jsonb_build_object('module_slug','modulo-um','id',pg_temp.id(50)),jsonb_build_object('module_slug','modulo-um','id',pg_temp.id(53)),
 jsonb_build_object('module_slug','modulo-um','id',pg_temp.id(57)),jsonb_build_object('module_slug','modulo-um','id',pg_temp.id(58)))
 and pg_temp.all_keys(pg_temp.card(:'sitemap'::jsonb->'courses','portal-curso')->'previews',array['id','module_slug'])
 and pg_temp.card(:'sitemap'::jsonb->'courses','portal-assinatura')->'previews'='[]'::jsonb,'só as prévias publicadas, na ordem do currículo');
reset role;

-- Capa e mídia, pela Edge.
set local role service_role;
select pg_temp.ok(public.app_portal_cover('portal-curso',pg_temp.id(90))='course-cover/'||pg_temp.id(20)||'/'||pg_temp.id(90)||'.png','capa pronta do curso público');
select pg_temp.ok(public.app_portal_cover('portal-assinatura',pg_temp.id(91)) is null,'capa com envio pendente dá nulo');
select pg_temp.ok(public.app_portal_cover('portal-assinatura',pg_temp.id(90)) is null and public.app_portal_cover('portal-curso',pg_temp.id(92)) is null,'capa de outro curso dá nulo');
select pg_temp.ok(public.app_portal_cover('portal-escondido',pg_temp.id(92)) is null,'capa de curso escondido dá nulo');
select pg_temp.ok(public.app_portal_media(pg_temp.id(50))=jsonb_build_object('storage_path',null,'video_id','dQw4w9WgXcQ','provider','youtube','bucket','icarus-private','can_access',true),
 'mídia da prévia no formato de app_media_access');
select pg_temp.ok(public.app_portal_media(pg_temp.id(53)) @> jsonb_build_object('storage_path','lesson/'||pg_temp.id(53)||'/'||pg_temp.id(93)||'.mp3','provider','supabase'),
 'arquivo pronto da prévia');
select pg_temp.refused(format('select public.app_portal_media(%L)',pg_temp.id(51)),'Aula indisponível.','mídia de aula fechada recusa');
select pg_temp.refused(format('select public.app_portal_media(%L)',pg_temp.id(56)),'Aula indisponível.','mídia de prévia em curso escondido recusa');
select pg_temp.refused(format('select public.app_portal_media(%L)',pg_temp.id(58)),'Arquivo não configurado ou upload pendente.','prévia com envio pendente recusa');
select pg_temp.refused(format('select public.app_portal_media(%L)',pg_temp.id(57)),'Arquivo não configurado ou upload pendente.','prévia de texto não tem mídia');
select pg_temp.ok(pg_temp.throttled('203.0.113.7',31)=30,'30 pedidos de mídia por minuto por IP');
select pg_temp.refused($q$select public.app_portal_media_throttle('203.0.113.7')$q$,'Muitas solicitações. Aguarde um minuto.','o 31º pedido do mesmo IP recusa');
select pg_temp.ok(pg_temp.throttled(' 203.0.113.8 ',1)=1,'outro IP tem o próprio limite');
reset role;
select pg_temp.ok((select count from public.rate_limits where actor_id=md5('portal-media-ip:203.0.113.7')::uuid and bucket='portal_media_ip')=30
 and exists(select 1 from public.rate_limits where actor_id=md5('portal-media-ip:203.0.113.8')::uuid and bucket='portal_media_ip')
 and (select count from public.rate_limits where actor_id=md5('portal-media')::uuid and bucket='portal_media')=31,'chaves do limite derivadas do IP aparado e da instalação');
delete from public.rate_limits where bucket in ('portal_media','portal_media_ip');
set local role service_role;
select pg_temp.ok(pg_temp.throttled(null,601)=600 and pg_temp.throttled('',1)=0,'600 pedidos por minuto na instalação, com ou sem IP');
reset role;

-- Esconder o curso tira ele de tudo na mesma hora.
update public.courses set portal_hidden=true where id=pg_temp.id(20);
set local role anon;
select pg_temp.ok(pg_temp.slugs(public.app_portal_sitemap()->'courses')=array['portal-avulso','portal-assinatura']
 and pg_temp.slugs(public.app_portal_catalog()->'items')=array['portal-avulso','portal-assinatura'],'curso escondido sai do sitemap e do catálogo');
select pg_temp.refused($q$select public.app_portal_course('portal-curso')$q$,'Curso indisponível.','curso escondido recusa');
select pg_temp.refused(format('select public.app_portal_lesson(%L)',pg_temp.id(50)),'Aula indisponível.','prévia do curso escondido recusa');
reset role;
set local role service_role;
select pg_temp.ok(public.app_portal_cover('portal-curso',pg_temp.id(90)) is null,'capa do curso escondido dá nulo');
reset role;

select count(*) as portal_public_assertions from portal_public_checks;
rollback;
