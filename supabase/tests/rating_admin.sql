\set ON_ERROR_STOP on
begin;

create temporary table rating_admin_checks(name text primary key);
grant insert on rating_admin_checks to authenticated,service_role;
create function pg_temp.ok(condition boolean, label text) returns void language plpgsql as $$
begin
 if condition is distinct from true then raise exception 'FAIL: %', label; end if;
 insert into rating_admin_checks values(label);
end $$;
create function pg_temp.denied(statement text, label text, expected text) returns void language plpgsql as $$
declare denied boolean:=false;
begin
 begin execute statement;
 exception when sqlstate 'P0001' then denied:=sqlerrm=expected;
 end;
 perform pg_temp.ok(denied,label);
end $$;
create function pg_temp.id(n integer) returns uuid language sql immutable as $$
 select ('c0ffee00-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid
$$;
create function pg_temp.login(n integer) returns void language plpgsql as $$
begin
 perform set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.id(n),'role','authenticated','aal','aal2','session_id',pg_temp.id(40+n))::text,true);
end $$;
create function pg_temp.ids(result jsonb) returns uuid[] language sql as $$
 select coalesce(array_agg((x->>'id')::uuid order by n),'{}') from jsonb_array_elements(result->'items') with ordinality i(x,n)
$$;

select pg_temp.ok(not exists(select 1 from pg_proc p where p.proname in ('app_admin_ratings','app_admin_rating_feature') and p.pronamespace='public'::regnamespace
 and (has_function_privilege('anon',p.oid,'execute') or has_function_privilege('service_role',p.oid,'execute') or not has_function_privilege('authenticated',p.oid,'execute')))
 and (select count(*) from pg_proc where proname in ('app_admin_ratings','app_admin_rating_feature') and pronamespace='public'::regnamespace)=2
 and to_regprocedure('public.app_admin_rating_feature(uuid,boolean,timestamptz)') is not null and to_regprocedure('public.app_admin_rating_feature(uuid,boolean)') is null,
 'app_admin_ratings e app_admin_rating_feature só para authenticated, sem a assinatura de dois argumentos');

-- Dois alunos, a equipe, um aluno que virou suporte e um aluno da demonstração.
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
 select pg_temp.id(n),'rating-admin-'||n||'@example.test',now(),'{"icarus_server_created":true}',jsonb_build_object('full_name',name)
 from (values(1,'Aluna Um'),(2,'Aluno Dois'),(3,'Admin fictício'),(4,'Instrutor fictício'),(5,'Moderador fictício'),
  (6,'Ex-aluno da equipe'),(7,'Aluno da demonstração'),(8,'Admin da demonstração')) v(n,name);
set constraints all immediate;
update public.profiles set role='admin' where id in (pg_temp.id(3),pg_temp.id(8));
update public.profiles set role='instructor' where id=pg_temp.id(4);
update public.profiles set role='moderator' where id=pg_temp.id(5);
update public.profiles set demo=true where id in (pg_temp.id(7),pg_temp.id(8));
insert into auth.sessions(id,user_id,created_at,updated_at,aal) select pg_temp.id(40+n),pg_temp.id(n),now(),now(),'aal2' from generate_series(1,8) n;

insert into public.courses(id,slug,title,status,access_mode) values
 (pg_temp.id(100),'curso-do-painel','Curso do painel','published','members'),
 (pg_temp.id(150),'outro-curso','Outro curso','published','members');
insert into public.modules(id,course_id,slug,title,status) values
 (pg_temp.id(101),pg_temp.id(100),'modulo','Módulo','published'),(pg_temp.id(151),pg_temp.id(150),'modulo','Módulo','published');
insert into public.sections(id,module_id,title,status) values
 (pg_temp.id(102),pg_temp.id(101),'Seção','published'),(pg_temp.id(152),pg_temp.id(151),'Seção','published');
insert into public.lessons(id,section_id,slug,title,status,type) values
 (pg_temp.id(110),pg_temp.id(102),'aula-um','Aula um','published','text'),
 (pg_temp.id(111),pg_temp.id(102),'aula-dois','Aula dois','published','text'),
 (pg_temp.id(160),pg_temp.id(152),'aula-de-outro','Aula de outro curso','published','text');
insert into public.live_events(id,title,guest,starts_at,duration_minutes,meeting_url,access_mode,status) values
 (pg_temp.id(200),'Encontro do painel','Convidado',now()-interval '6 days',60,'https://meet.google.com/aab-bbcd-eee','members','published');

-- Seis avaliações de alunos (média 19/6), uma de quem hoje é equipe e uma da demonstração.
-- A de 01/11/2025 às 02:30 UTC é 31/10 em Brasília. A 303 foi criada há 40 dias e editada hoje, como no convite da conclusão.
insert into public.ratings(id,user_id,course_id,lesson_id,event_id,stars,comment,created_at) values
 (pg_temp.id(301),pg_temp.id(1),pg_temp.id(100),null,null,5,'Curso ótimo.',now()-interval '1 day'),
 (pg_temp.id(302),pg_temp.id(2),pg_temp.id(100),null,null,3,'',now()-interval '2 days'),
 (pg_temp.id(303),pg_temp.id(1),null,pg_temp.id(110),null,4,'Aula boa.',now()-interval '40 days'),
 (pg_temp.id(304),pg_temp.id(2),null,pg_temp.id(160),null,2,'',now()-interval '3 days'),
 (pg_temp.id(305),pg_temp.id(1),null,null,pg_temp.id(200),1,'Áudio ruim.',now()-interval '5 days'),
 (pg_temp.id(306),pg_temp.id(1),null,pg_temp.id(111),null,4,'',timestamptz '2025-11-01 02:30:00+00'),
 (pg_temp.id(307),pg_temp.id(6),pg_temp.id(150),null,null,5,'Da equipe.',now()),
 (pg_temp.id(308),pg_temp.id(7),pg_temp.id(100),null,null,1,'Da demonstração.',now());
update public.ratings set updated_at=created_at where id<>pg_temp.id(303);
update public.profiles set role='support' where id=pg_temp.id(6);

set local role authenticated;
select pg_temp.login(1);
select pg_temp.denied('select public.app_admin_ratings()','aluno não abre o painel','Operação não permitida.');
select pg_temp.login(5);
select pg_temp.denied('select public.app_admin_ratings()','moderador não abre o painel','Operação não permitida.');

select pg_temp.login(4);
select public.app_admin_ratings() as everything \gset
select pg_temp.ok(pg_temp.ids(:'everything')=array[pg_temp.id(303),pg_temp.id(301),pg_temp.id(302),pg_temp.id(304),pg_temp.id(305),pg_temp.id(306)],
 'instrutor vê só as avaliações de alunos, da última edição mais recente para a mais antiga');
select pg_temp.ok((:'everything'::jsonb-'items')='{"summary":{"count":6,"average":3.2,"distribution":[1,1,1,2,1]},"total":6,"page":1,"page_size":20}'::jsonb,
 'resumo com contagem, média de uma casa e distribuição de 1 a 5 estrelas');
select pg_temp.ok((select array_agg(k order by k) from jsonb_object_keys(:'everything'::jsonb->'items'->0) k)
 =array['comment','course_title','created_at','featured','id','member_name','stars','target','target_title','updated_at'],'cada item traz só os campos do painel');
select pg_temp.ok((:'everything'::jsonb->'items'->0->>'created_at')::timestamptz=now()-interval '40 days'
 and (:'everything'::jsonb->'items'->0->>'updated_at')::timestamptz=now(),'item traz a criação e a última edição');
select pg_temp.ok(((:'everything'::jsonb->'items'->1)-'id'-'created_at'-'updated_at')='{"target":"course","target_title":"Curso do painel","course_title":"Curso do painel","stars":5,"comment":"Curso ótimo.","featured":false,"member_name":"Aluna Um"}'::jsonb
 and (:'everything'::jsonb->'items'->0) @> '{"target":"lesson","target_title":"Aula um","course_title":"Curso do painel","comment":"Aula boa."}'
 and (:'everything'::jsonb->'items'->4) @> '{"target":"event","target_title":"Encontro do painel","course_title":null}',
 'curso, aula e encontro trazem o título do alvo e do curso');

select pg_temp.ok(pg_temp.ids(public.app_admin_ratings('course'))=array[pg_temp.id(301),pg_temp.id(302)]
 and public.app_admin_ratings('course')->'summary'='{"count":2,"average":4.0,"distribution":[0,0,1,0,1]}','filtro por tipo vale para a lista e o resumo');
select pg_temp.ok(public.app_admin_ratings('lesson')->'summary'->'average'='3.3','média arredondada para uma casa');
select pg_temp.ok(pg_temp.ids(public.app_admin_ratings(null,pg_temp.id(100)))=array[pg_temp.id(303),pg_temp.id(301),pg_temp.id(302),pg_temp.id(306)],
 'filtro por curso traz o curso e as aulas dele');
select pg_temp.ok(pg_temp.ids(public.app_admin_ratings('lesson',pg_temp.id(100)))=array[pg_temp.id(303),pg_temp.id(306)],'tipo e curso juntos');
select pg_temp.ok(public.app_admin_ratings('event',pg_temp.id(100))='{"summary":{"count":0,"average":null,"distribution":[0,0,0,0,0]},"items":[],"total":0,"page":1,"page_size":20}',
 'sem resultado, média nula e distribuição zerada');
select pg_temp.ok(pg_temp.ids(public.app_admin_ratings(null,null,(now() at time zone 'America/Sao_Paulo')::date-3,(now() at time zone 'America/Sao_Paulo')::date))
 =array[pg_temp.id(303),pg_temp.id(301),pg_temp.id(302),pg_temp.id(304)],'período inclui o primeiro e o último dia');
select pg_temp.ok(pg_temp.ids(public.app_admin_ratings(null,null,(now() at time zone 'America/Sao_Paulo')::date-6,(now() at time zone 'America/Sao_Paulo')::date))
 =array[pg_temp.id(303),pg_temp.id(301),pg_temp.id(302),pg_temp.id(304),pg_temp.id(305)],'criada há 40 dias e editada hoje entra nos últimos 7 dias, em primeiro');
select pg_temp.ok(pg_temp.ids(public.app_admin_ratings(null,null,date '2025-10-31',date '2025-10-31'))=array[pg_temp.id(306)]
 and pg_temp.ids(public.app_admin_ratings(null,null,date '2025-11-01',date '2025-11-01'))='{}','o dia do período segue o horário de Brasília');
select pg_temp.ok(pg_temp.ids(public.app_admin_ratings(null,null,null,(now() at time zone 'America/Sao_Paulo')::date-30))=array[pg_temp.id(306)]
 and pg_temp.ids(public.app_admin_ratings(null,null,(now() at time zone 'America/Sao_Paulo')::date-2))=array[pg_temp.id(303),pg_temp.id(301),pg_temp.id(302)],'período aberto de um lado');
select pg_temp.ok(public.app_admin_ratings(p_page=>2) @> '{"items":[],"total":6,"page":2,"page_size":20}','segunda página vazia com o total');
select pg_temp.denied($q$select public.app_admin_ratings('podcast')$q$,'tipo fora da lista recusado','Filtros inválidos.');
select pg_temp.denied($q$select public.app_admin_ratings(p_page=>0)$q$,'página zero recusada','Filtros inválidos.');
select pg_temp.denied($q$select public.app_admin_ratings(null,null,date '2026-11-02',date '2026-11-01')$q$,'início depois do fim recusado','Período inválido.');

-- Depoimento: só o admin marca, e só avaliação de curso com comentário.
select pg_temp.denied(format('select public.app_admin_rating_feature(%L,true)',pg_temp.id(301)),'instrutor não marca depoimento','Operação não permitida.');
select pg_temp.login(3);
select pg_temp.ok(pg_temp.ids(public.app_admin_ratings())=pg_temp.ids(:'everything'),'admin vê a mesma lista do instrutor');
select pg_temp.denied(format('select public.app_admin_rating_feature(%L,true)',pg_temp.id(302)),'curso sem comentário não vira depoimento','Só comentários de curso viram depoimento.');
select pg_temp.denied(format('select public.app_admin_rating_feature(%L,true)',pg_temp.id(303)),'aula não vira depoimento','Só comentários de curso viram depoimento.');
select pg_temp.denied(format('select public.app_admin_rating_feature(%L,true)',pg_temp.id(305)),'encontro não vira depoimento','Só comentários de curso viram depoimento.');
select pg_temp.denied(format('select public.app_admin_rating_feature(%L,true)',pg_temp.id(307)),'avaliação de quem virou equipe indisponível','Avaliação indisponível.');
select pg_temp.denied(format('select public.app_admin_rating_feature(%L,true)',pg_temp.id(308)),'avaliação da demonstração indisponível para o admin real','Avaliação indisponível.');
select pg_temp.denied(format('select public.app_admin_rating_feature(%L,true)',pg_temp.id(999)),'avaliação inexistente indisponível','Avaliação indisponível.');
select pg_temp.denied(format('select public.app_admin_rating_feature(%L,null)',pg_temp.id(301)),'escolha nula recusada','Operação não permitida.');
-- O aluno edita o comentário depois que o admin abriu o painel, como app_rate faz.
select public.app_admin_ratings('course')->'items'->0->>'updated_at' as seen \gset
reset role;
update public.ratings set comment='Curso ótimo, revisado.',updated_at=now() where id=pg_temp.id(301);
set local role authenticated;
select pg_temp.denied(format('select public.app_admin_rating_feature(%L,true,%L)',pg_temp.id(301),:'seen'),'texto editado depois da leitura não vira depoimento','O comentário mudou. Confira o texto novo.');
select pg_temp.denied(format('select public.app_admin_rating_feature(%L,true)',pg_temp.id(301)),'ligar sem a versão lida recusado','O comentário mudou. Confira o texto novo.');
reset role;
select pg_temp.ok(not (select featured from public.ratings where id=pg_temp.id(301)),'recusa mantém o depoimento desligado');
set local role authenticated;
select public.app_admin_ratings('course')->'items'->0->>'updated_at' as seen \gset
select pg_temp.ok(public.app_admin_rating_feature(pg_temp.id(301),true,:'seen')=jsonb_build_object('id',pg_temp.id(301),'featured',true),'admin marca o comentário com a versão que leu');
select pg_temp.ok(public.app_admin_ratings('course')->'items'->0 @> '{"featured":true}','lista mostra o depoimento marcado');
select pg_temp.ok(public.app_admin_rating_feature(pg_temp.id(302),false)=jsonb_build_object('id',pg_temp.id(302),'featured',false),'desmarcar o que não é depoimento não falha');
select pg_temp.ok(public.app_admin_rating_feature(pg_temp.id(301),false)->'featured'='false','admin desmarca o depoimento sem informar a versão');
select public.app_admin_audit('depoimento') as audit \gset
reset role;
select pg_temp.ok((select updated_at from public.ratings where id=pg_temp.id(301))=:'seen'::timestamptz,'marcar e desmarcar não mudam a data da avaliação');
select pg_temp.ok((select array_agg(action order by created_at,action) from public.audit_events where target_type='ratings')=array['feature','unfeature']
 and not exists(select 1 from public.audit_events where target_type='ratings' and (actor_id<>pg_temp.id(3) or target_id<>pg_temp.id(301))),
 'marcar e desmarcar ficam na auditoria, sem registro para o que não mudou');
select pg_temp.ok(jsonb_array_length(:'audit'::jsonb->'items')=2 and (:'audit'::jsonb->'items') @> jsonb_build_array(
 jsonb_build_object('action_label','Marcação de depoimento','target_label','Avaliação','target_name','Curso ótimo, revisado.','target_path','/admin/avaliacoes'),
 jsonb_build_object('action_label','Remoção de depoimento','target_label','Avaliação')),'auditoria mostra as ações com rótulos legíveis');

-- Aluno suspenso sai do painel, como do ranking, da média e dos depoimentos; a demonstração só vê a própria turma.
update public.profiles set suspended=true where id=pg_temp.id(2);
set local role authenticated;
select pg_temp.ok((select array_agg(x order by x) from unnest(pg_temp.ids(public.app_admin_ratings())) x)=array[pg_temp.id(301),pg_temp.id(303),pg_temp.id(305),pg_temp.id(306)]
 and public.app_admin_ratings()->'summary'='{"count":4,"average":3.5,"distribution":[1,0,0,2,1]}','avaliações de aluno suspenso saem da lista e do resumo');
select pg_temp.login(8);
select pg_temp.ok(pg_temp.ids(public.app_admin_ratings())=array[pg_temp.id(308)],'admin da demonstração vê só as avaliações da demonstração');
reset role;

select count(*) as rating_admin_assertions from rating_admin_checks;
rollback;
