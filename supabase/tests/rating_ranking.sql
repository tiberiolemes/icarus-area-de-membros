\set ON_ERROR_STOP on
begin;

create temporary table rating_ranking_checks(name text primary key);
grant insert on rating_ranking_checks to authenticated,service_role;
create function pg_temp.ok(condition boolean, label text) returns void language plpgsql as $$
begin
 if condition is distinct from true then raise exception 'FAIL: %', label; end if;
 insert into rating_ranking_checks values(label);
end $$;
create function pg_temp.id(n integer) returns uuid language sql immutable as $$
 select ('29000200-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid
$$;
create function pg_temp.login(n integer) returns void language plpgsql as $$
begin
 perform set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.id(n),'role','authenticated','aal','aal2','session_id',pg_temp.id(40+n))::text,true);
end $$;
create function pg_temp.points() returns integer language sql as $$
 select (public.app_ranking()->'own'->>'points')::integer
$$;
create function pg_temp.podium() returns jsonb language sql as $$
 select coalesce(jsonb_agg(e->'points' order by (e->>'position')::integer),'[]') from jsonb_array_elements(public.app_ranking()->'podium') e
$$;

-- Funções recriadas mantêm os mesmos grants.
select pg_temp.ok(not has_function_privilege('anon','app_private.record_ranking_event()','execute')
 and not has_function_privilege('authenticated','app_private.record_ranking_event()','execute')
 and not has_function_privilege('service_role','app_private.record_ranking_event()','execute')
 and has_function_privilege('authenticated','public.app_ranking(text,integer,date,date)','execute')
 and not has_function_privilege('anon','public.app_ranking(text,integer,date,date)','execute')
 and not has_function_privilege('service_role','public.app_ranking(text,integer,date,date)','execute')
 and has_function_privilege('service_role','public.app_admin_delete(uuid,text,uuid)','execute')
 and not has_function_privilege('authenticated','public.app_admin_delete(uuid,text,uuid)','execute')
 and not has_function_privilege('anon','public.app_admin_delete(uuid,text,uuid)','execute')
 and has_function_privilege('authenticated','public.app_admin_delete_preview(text,uuid)','execute')
 and not has_function_privilege('anon','public.app_admin_delete_preview(text,uuid)','execute')
 and not has_function_privilege('service_role','public.app_admin_delete_preview(text,uuid)','execute'),'grants das funções recriadas');

-- 1 e 2 alunos, 3 admin.
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
select pg_temp.id(n),'rating-ranking-'||n||'@example.test',now(),'{"icarus_server_created":true}',
 jsonb_build_object('full_name','Pessoa fictícia '||n) from generate_series(1,3) n;
set constraints all immediate;
update public.profiles set role='admin' where id=pg_temp.id(3);
insert into auth.sessions(id,user_id,created_at,updated_at,aal)
select pg_temp.id(40+n),pg_temp.id(n),now(),now(),'aal2' from generate_series(1,3) n;
insert into public.app_sessions(id,user_id,expires_at) select pg_temp.id(40+n),pg_temp.id(n),now()+interval '1 hour' from generate_series(1,3) n;

-- Curso de uma aula: concluir a aula já passa dos 30%.
insert into public.courses(id,slug,title,status,access_mode) values(pg_temp.id(100),'curso-pontos-avaliacao','Curso fictício','published','members');
insert into public.modules(id,course_id,slug,title,status) values(pg_temp.id(101),pg_temp.id(100),'modulo-pontos','Módulo','published');
insert into public.sections(id,module_id,title,status) values(pg_temp.id(102),pg_temp.id(101),'Seção','published');
insert into public.lessons(id,section_id,slug,title,status,type) values(pg_temp.id(103),pg_temp.id(102),'aula-pontos','Aula','published','text');
insert into public.live_events(id,title,guest,starts_at,duration_minutes,meeting_url,access_mode,status) values
 (pg_temp.id(200),'Encontro fictício','Convidado',now()-interval '1 day 1 hour',60,'https://meet.google.com/aab-bbcd-eee','members','published');
insert into public.live_event_rsvps(event_id,user_id) values(pg_temp.id(200),pg_temp.id(1)),(pg_temp.id(200),pg_temp.id(2));
-- Concluir a aula vale 8 pontos para cada aluno.
insert into public.lesson_progress(user_id,lesson_id,completed_at) values(pg_temp.id(1),pg_temp.id(103),now()),(pg_temp.id(2),pg_temp.id(103),now());

set local role authenticated;
select pg_temp.login(1);
select pg_temp.ok(public.app_ranking()->'rules'='{"post":5,"reply":3,"like":1,"lesson":8,"certificate":15,"rating_lesson":2,"rating_event":3,"rating_course":10}',
 'app_ranking devolve as três regras de avaliação');
select pg_temp.ok(pg_temp.points()=8,'antes de avaliar, só a aula concluída');
select public.app_rate('lesson',pg_temp.id(103),4);
select pg_temp.ok(pg_temp.points()=10,'avaliar a aula vale 2 pontos');
select public.app_rate('course',pg_temp.id(100),5,'Curso bom.');
select pg_temp.ok(pg_temp.points()=20,'avaliar o curso vale 10 pontos');
select public.app_rate('event',pg_temp.id(200),3);
select pg_temp.ok(pg_temp.points()=23,'avaliar o encontro vale 3 pontos');
select public.app_rate('lesson',pg_temp.id(103),1,'Mudei de ideia.'),public.app_rate('course',pg_temp.id(100),2,'Outro texto.'),public.app_rate('event',pg_temp.id(200),5);
select pg_temp.ok(pg_temp.points()=23,'atualizar as três avaliações não pontua de novo');
reset role;
select pg_temp.ok((select array_agg(kind||':'||source_id order by kind) from app_private.ranking_events
 where recipient_id=pg_temp.id(1) and actor_id=pg_temp.id(1) and kind like 'rating_%')
 =array['rating_course:'||pg_temp.id(100),'rating_event:'||pg_temp.id(200),'rating_lesson:'||pg_temp.id(103)],
 'um evento por item, com o id do alvo como fonte');

-- Avaliação de admin não pontua, mesmo gravada direto na tabela.
insert into public.ratings(user_id,lesson_id,stars) values(pg_temp.id(3),pg_temp.id(103),5);
select pg_temp.ok(not exists(select 1 from app_private.ranking_events where recipient_id=pg_temp.id(3)),'avaliação de admin não pontua');

-- Membro suspenso sai do ranking e não pontua mais.
set local role authenticated;
select pg_temp.login(2);
select public.app_rate('lesson',pg_temp.id(103),5);
select pg_temp.ok(pg_temp.points()=10,'segundo aluno pontua a avaliação da aula');
select pg_temp.login(1);
select pg_temp.ok(pg_temp.podium()='[23,10]','os dois alunos no pódio');
reset role;
update public.profiles set suspended=true where id=pg_temp.id(2);
insert into public.ratings(user_id,course_id,stars) values(pg_temp.id(2),pg_temp.id(100),5);
select pg_temp.ok(not exists(select 1 from app_private.ranking_events where recipient_id=pg_temp.id(2) and kind='rating_course'),'avaliação de membro suspenso não pontua');
set local role authenticated;
select pg_temp.ok(pg_temp.podium()='[23]','membro suspenso fica fora do ranking');

-- Sem a avaliação (encontro apagado leva a avaliação em cascata), o ponto deixa de contar.
reset role;
delete from public.ratings where user_id=pg_temp.id(1) and event_id=pg_temp.id(200);
set local role authenticated;
select pg_temp.ok(pg_temp.points()=20,'ponto de avaliação só conta com a avaliação existente');

-- A prévia da exclusão conta todas as avaliações da aula, inclusive a do admin gravada direto.
select pg_temp.login(3);
select pg_temp.ok(public.app_admin_delete_preview('lessons',pg_temp.id(103))->'ratings'='3','prévia da exclusão da aula conta as avaliações dela');
select pg_temp.login(1);
-- Excluir a aula para sempre tira os pontos da conclusão e da avaliação dela.
set local role service_role;
select set_config('request.headers',jsonb_build_object('x-icarus-session-id',pg_temp.id(43),'x-icarus-aal','aal2')::text,true);
select public.app_admin_delete(pg_temp.id(3),'lessons',pg_temp.id(103));
reset role;
select pg_temp.ok(not exists(select 1 from app_private.ranking_events where source_id=pg_temp.id(103)),'exclusão definitiva apaga os pontos da aula e da avaliação');
set local role authenticated;
select pg_temp.ok(pg_temp.points()=10,'excluir a aula tira os 2 pontos da avaliação e mantém os do curso');
reset role;

select count(*) as rating_ranking_assertions from rating_ranking_checks;
rollback;
