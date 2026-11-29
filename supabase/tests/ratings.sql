\set ON_ERROR_STOP on
begin;

create temporary table ratings_checks(name text primary key);
grant insert on ratings_checks to authenticated,service_role;
create function pg_temp.ok(condition boolean, label text) returns void language plpgsql as $$
begin
 if condition is distinct from true then raise exception 'FAIL: %', label; end if;
 insert into ratings_checks values(label);
end $$;
-- expected é a mensagem exata da recusa, 'permission' para falta de privilégio ou 'check' para restrição da tabela.
create function pg_temp.denied(statement text, label text, expected text) returns void language plpgsql as $$
declare denied boolean:=false;
begin
 begin execute statement;
 exception when insufficient_privilege then denied:=expected='permission';
 when check_violation then denied:=expected='check';
 when sqlstate 'P0001' then denied:=sqlerrm=expected;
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

-- Tabelas fechadas, com leitura e escrita só pelas RPCs.
select pg_temp.ok((select bool_and(relrowsecurity) and count(*)=2 from pg_class where oid in ('public.ratings'::regclass,'public.live_event_joins'::regclass)),'RLS ligada em ratings e live_event_joins');
select pg_temp.ok(not exists(select 1 from unnest(array['public.ratings','public.live_event_joins']) t, unnest(array['anon','authenticated','service_role']) r
 where has_table_privilege(r,t,'select,insert,update,delete')),'anon, authenticated e service_role sem privilégio nas tabelas');
select pg_temp.ok(not exists(select 1 from pg_proc p where p.proname in ('app_rate','app_my_rating','app_live_event_link') and p.pronamespace='public'::regnamespace
 and (has_function_privilege('anon',p.oid,'execute') or has_function_privilege('service_role',p.oid,'execute') or not has_function_privilege('authenticated',p.oid,'execute'))),
 'app_rate, app_my_rating e app_live_event_link só para authenticated');

insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
 (pg_temp.id(1),'ratings-member@example.test',now(),'{"icarus_server_created":true}','{"full_name":"Aluno fictício"}'),
 (pg_temp.id(2),'ratings-admin@example.test',now(),'{"icarus_server_created":true}','{"full_name":"Admin fictício"}');
set constraints all immediate;
update public.profiles set role='admin' where id=pg_temp.id(2);
insert into auth.sessions(id,user_id,created_at,updated_at,aal) values
 (pg_temp.id(41),pg_temp.id(1),now(),now(),'aal2'),(pg_temp.id(42),pg_temp.id(2),now(),now(),'aal2');

-- Curso com 10 aulas publicadas e um curso sem aulas.
insert into public.courses(id,slug,title,status,access_mode) values
 (pg_temp.id(100),'curso-avaliado','Curso avaliado','published','members'),
 (pg_temp.id(150),'curso-vazio','Curso sem aulas','published','members');
insert into public.modules(id,course_id,slug,title,status) values(pg_temp.id(101),pg_temp.id(100),'modulo-avaliado','Módulo','published');
insert into public.sections(id,module_id,title,status) values(pg_temp.id(102),pg_temp.id(101),'Seção','published');
insert into public.lessons(id,section_id,slug,title,status,type,order_index)
 select pg_temp.id(110+n),pg_temp.id(102),'aula-'||n,'Aula '||n,'published','text',n from generate_series(0,9) n;

-- Encontros: terminado há 2 dias, há 8 dias, em andamento, terminado com só o link pedido e rascunho terminado.
insert into public.live_events(id,title,guest,starts_at,duration_minutes,meeting_url,recording_url,access_mode,status) values
 (pg_temp.id(200),'Encontro recente','Convidado',now()-interval '2 days 1 hour',60,'https://meet.google.com/aab-bbcd-eee','https://recordings.example.test/recente.mp4','members','published'),
 (pg_temp.id(201),'Encontro antigo','Convidado',now()-interval '8 days 1 hour',60,'https://meet.google.com/aab-bbcd-eee',null,'members','published'),
 (pg_temp.id(202),'Encontro ao vivo','Convidado',now()-interval '10 minutes',60,'https://meet.google.com/aab-bbcd-eee',null,'members','published'),
 (pg_temp.id(203),'Encontro de ontem','Convidado',now()-interval '1 day 1 hour',60,'https://meet.google.com/aab-bbcd-eee',null,'members','published'),
 (pg_temp.id(204),'Encontro em rascunho','Convidado',now()-interval '1 day 1 hour',60,'https://meet.google.com/aab-bbcd-eee',null,'members','draft');
insert into public.live_event_rsvps(event_id,user_id) values(pg_temp.id(201),pg_temp.id(1)),(pg_temp.id(204),pg_temp.id(1));

-- Curso, aula e encontro do plano que o aluno vai perder.
insert into public.plans(id,name,slug,price_cents,access_months,active) values(pg_temp.id(10),'Plano fictício','plano-avaliacao',0,1,true);
insert into public.subscriptions(user_id,plan_id,starts_at,ends_at,source) values(pg_temp.id(1),pg_temp.id(10),now()-interval '1 day',now()+interval '1 day','courtesy');
insert into public.courses(id,slug,title,status,access_mode,plan_ids) values(pg_temp.id(160),'curso-do-plano','Curso do plano','published','plans',array[pg_temp.id(10)]);
insert into public.modules(id,course_id,slug,title,status) values(pg_temp.id(161),pg_temp.id(160),'modulo-do-plano','Módulo','published');
insert into public.sections(id,module_id,title,status) values(pg_temp.id(162),pg_temp.id(161),'Seção','published');
insert into public.lessons(id,section_id,slug,title,status,type) values(pg_temp.id(163),pg_temp.id(162),'aula-do-plano','Aula do plano','published','text');
insert into public.lesson_progress(user_id,lesson_id,completed_at) values(pg_temp.id(1),pg_temp.id(163),now());
insert into public.live_events(id,title,guest,starts_at,duration_minutes,meeting_url,access_mode,plan_ids,status) values
 (pg_temp.id(205),'Encontro do plano','Convidado',now()-interval '1 day 1 hour',60,'https://meet.google.com/aab-bbcd-eee','plans',array[pg_temp.id(10)],'published');
insert into public.live_event_rsvps(event_id,user_id) values(pg_temp.id(205),pg_temp.id(1));

set local role authenticated;
select pg_temp.login(2);
select pg_temp.denied($q$select public.app_rate('lesson',pg_temp.id(110),5)$q$,'admin recusado','Somente alunos avaliam.');
select pg_temp.login(1);
select pg_temp.denied('select * from public.ratings','aluno sem select em ratings','permission');
select pg_temp.denied('select * from public.live_event_joins','aluno sem select em live_event_joins','permission');
select pg_temp.denied($q$select public.app_rate('lesson',pg_temp.id(110),5)$q$,'aula sem progresso recusada','Conclua a aula para avaliar.');
reset role;
insert into public.lesson_progress(user_id,lesson_id,position_seconds) values(pg_temp.id(1),pg_temp.id(110),30);
set local role authenticated;
select pg_temp.denied($q$select public.app_rate('lesson',pg_temp.id(110),5)$q$,'aula começada e não concluída recusada','Conclua a aula para avaliar.');
select pg_temp.ok(public.app_my_rating('lesson',pg_temp.id(110)) is null,'sem avaliação, app_my_rating devolve null');
reset role;
update public.lesson_progress set completed_at=now() where user_id=pg_temp.id(1) and lesson_id=pg_temp.id(110);
set local role authenticated;

select public.app_rate('lesson',pg_temp.id(110),4,E'  Gostei da aula.\n') as first_rating \gset
select pg_temp.ok((:'first_rating'::jsonb-'id')='{"target":"lesson","stars":4,"comment":"Gostei da aula.","featured":false,"first":true}'::jsonb and :'first_rating'::jsonb->>'id' is not null,'aula concluída grava com first verdadeiro e comentário aparado');
select public.app_rate('lesson',pg_temp.id(110),5,null) as second_rating \gset
select pg_temp.ok(:'second_rating'::jsonb->>'id'=:'first_rating'::jsonb->>'id' and (:'second_rating'::jsonb->'first')='false' and (:'second_rating'::jsonb->'stars')='5','segunda chamada atualiza a mesma avaliação com first falso');
select pg_temp.ok(:'second_rating'::jsonb->>'comment'='Gostei da aula.','comentário nulo mantém o atual');
select pg_temp.ok(public.app_rate('lesson',pg_temp.id(110),5,E'   \n\t ')->>'comment'='','comentário só com espaços vira vazio');
select pg_temp.denied($q$select public.app_rate('lesson',pg_temp.id(110),6)$q$,'6 estrelas recusadas','Escolha de 1 a 5 estrelas.');
select pg_temp.denied($q$select public.app_rate('lesson',pg_temp.id(110),0)$q$,'0 estrela recusada','Escolha de 1 a 5 estrelas.');
select pg_temp.denied($q$select public.app_rate('lesson',pg_temp.id(110),null)$q$,'estrela nula recusada','Escolha de 1 a 5 estrelas.');
select pg_temp.denied($q$select public.app_rate('lesson',pg_temp.id(110),5,repeat('a',2001))$q$,'comentário com 2.001 caracteres recusado','Comentário com até 2.000 caracteres.');
select pg_temp.ok(length(public.app_rate('lesson',pg_temp.id(110),5,'  '||repeat('a',2000)||'  ')->>'comment')=2000,'limite de 2.000 caracteres vale depois de aparar');
select pg_temp.denied($q$select public.app_rate('podcast',pg_temp.id(110),5)$q$,'alvo fora da lista recusado','Operação não permitida.');
select pg_temp.ok((select array_agg(k order by k) from jsonb_object_keys(public.app_my_rating('lesson',pg_temp.id(110))) k)=array['comment','featured','stars','updated_at']
 and public.app_my_rating('lesson',pg_temp.id(110))->'stars'='5','app_my_rating devolve stars, comment, featured e updated_at');
reset role;
select pg_temp.ok((select count(*) from public.ratings where user_id=pg_temp.id(1) and lesson_id=pg_temp.id(110))=1,'uma linha só por aluno e aula');
select pg_temp.denied(format('update public.ratings set featured=true where lesson_id=%L',pg_temp.id(110)),'aula não vira depoimento','check');

-- Curso com 30% das aulas publicadas concluídas (2 de 10 não basta, 3 de 10 basta).
insert into public.lesson_progress(user_id,lesson_id,completed_at) values(pg_temp.id(1),pg_temp.id(111),now());
set local role authenticated;
select pg_temp.denied($q$select public.app_rate('course',pg_temp.id(100),5)$q$,'curso com 2 de 10 aulas recusado','Avalie o curso a partir de 30% das aulas concluídas.');
select pg_temp.denied($q$select public.app_rate('course',pg_temp.id(150),5)$q$,'curso sem aulas recusado','Avalie o curso a partir de 30% das aulas concluídas.');
select pg_temp.denied($q$select public.app_rate('course',pg_temp.id(999),5)$q$,'curso inexistente recusado','Você não tem acesso a este conteúdo.');
reset role;
insert into public.lesson_progress(user_id,lesson_id,completed_at) values(pg_temp.id(1),pg_temp.id(112),now());
set local role authenticated;
select pg_temp.ok(public.app_rate('course',pg_temp.id(100),5,'Curso excelente.') @> '{"target":"course","stars":5,"comment":"Curso excelente.","first":true}','curso com 3 de 10 aulas aceito');
reset role;
update public.ratings set featured=true where course_id=pg_temp.id(100);
select pg_temp.denied(format('update public.ratings set comment=%L where course_id=%L','',pg_temp.id(100)),'depoimento exige comentário','check');
set local role authenticated;
select pg_temp.ok(public.app_rate('course',pg_temp.id(100),4,null)->'featured'='true','só mudar as estrelas mantém o depoimento');
select pg_temp.ok(public.app_rate('course',pg_temp.id(100),4,' Curso excelente. ')->'featured'='true','o mesmo comentário mantém o depoimento');
select pg_temp.ok(public.app_rate('course',pg_temp.id(100),4,'Curso muito bom.') @> '{"featured":false,"comment":"Curso muito bom.","first":false}','mudar o comentário tira o depoimento');

-- Encontro publicado, terminado há no máximo 7 dias, com presença confirmada ou link pedido.
select pg_temp.denied($q$select public.app_rate('event',pg_temp.id(200),5)$q$,'encontro sem presença recusado','A avaliação deste encontro não está disponível.');
select pg_temp.ok(public.app_live_event_link(pg_temp.id(200),true)='https://recordings.example.test/recente.mp4','gravação liberada depois do encontro');
reset role;
select pg_temp.ok(not exists(select 1 from public.live_event_joins where event_id=pg_temp.id(200)),'pedir a gravação não conta como entrada');
insert into public.live_event_rsvps(event_id,user_id) values(pg_temp.id(200),pg_temp.id(1));
set local role authenticated;
select pg_temp.ok(public.app_rate('event',pg_temp.id(200),5) @> '{"target":"event","stars":5,"comment":"","first":true}','encontro com presença terminado há 2 dias aceito');
select pg_temp.denied($q$select public.app_rate('event',pg_temp.id(201),5)$q$,'encontro terminado há 8 dias recusado','A avaliação deste encontro não está disponível.');
select pg_temp.denied($q$select public.app_rate('event',pg_temp.id(204),5)$q$,'encontro em rascunho recusado','A avaliação deste encontro não está disponível.');
select pg_temp.ok(public.app_live_event_link(pg_temp.id(202),false)='https://meet.google.com/aab-bbcd-eee','link da sala liberado durante o encontro');
select pg_temp.ok(public.app_live_event_link(pg_temp.id(202),false)='https://meet.google.com/aab-bbcd-eee','pedir o link de novo continua liberado');
select pg_temp.denied($q$select public.app_rate('event',pg_temp.id(202),5)$q$,'encontro em andamento recusado','A avaliação deste encontro não está disponível.');
reset role;
select pg_temp.ok((select count(*) from public.live_event_joins where event_id=pg_temp.id(202) and user_id=pg_temp.id(1))=1,'app_live_event_link da sala grava uma entrada só');
insert into public.live_event_joins(event_id,user_id) values(pg_temp.id(203),pg_temp.id(1));
set local role authenticated;
select pg_temp.ok(public.app_rate('event',pg_temp.id(203),3)->'first'='true','link pedido conta como presença');
reset role;
update app_private.installation_modules set enabled=false where key='live_events';
set local role authenticated;
select pg_temp.denied($q$select public.app_rate('event',pg_temp.id(203),4)$q$,'Encontros desligado recusa avaliar encontro','Este recurso está desativado nesta plataforma.');
reset role;
update app_private.installation_modules set enabled=true where key='live_events';

-- Avaliar exige o acesso de agora. Com o plano, os três alvos aceitam; sem ele, os três recusam, inclusive para atualizar.
set local role authenticated;
select pg_temp.ok(public.app_rate('lesson',pg_temp.id(163),5)->'first'='true' and public.app_rate('course',pg_temp.id(160),5)->'first'='true'
 and public.app_rate('event',pg_temp.id(205),5)->'first'='true','com o plano, aula, curso e encontro do plano aceitos');
reset role;
update public.subscriptions set revoked_at=now() where user_id=pg_temp.id(1);
set local role authenticated;
select pg_temp.denied($q$select public.app_rate('lesson',pg_temp.id(163),4)$q$,'aula concluída sem acesso atual recusada','Você não tem acesso a este conteúdo.');
select pg_temp.denied($q$select public.app_rate('course',pg_temp.id(160),4)$q$,'curso sem acesso atual recusado','Você não tem acesso a este conteúdo.');
select pg_temp.denied($q$select public.app_rate('event',pg_temp.id(205),4)$q$,'encontro sem acesso atual recusado','Você não tem acesso a este conteúdo.');
reset role;

-- Exclusão definitiva da aula leva a avaliação pela cascata.
delete from public.lesson_progress where lesson_id=pg_temp.id(110);
delete from public.lessons where id=pg_temp.id(110);
select pg_temp.ok(not exists(select 1 from public.ratings where lesson_id=pg_temp.id(110)) and (select count(*) from public.ratings where user_id=pg_temp.id(1))=6,'excluir a aula apaga só a avaliação dela');

-- Export LGPD traz só as avaliações e entradas do titular.
insert into public.ratings(user_id,lesson_id,stars) values(pg_temp.id(2),pg_temp.id(111),1);
insert into public.live_event_joins(event_id,user_id) values(pg_temp.id(202),pg_temp.id(2));
set local role authenticated;
select public.app_export_data() as exported \gset
reset role;
select pg_temp.ok(jsonb_array_length(:'exported'::jsonb->'ratings')=6 and (:'exported'::jsonb->'ratings') @> jsonb_build_array(
 jsonb_build_object('target','course','target_id',pg_temp.id(100),'stars',4,'comment','Curso muito bom.','featured',false),
 jsonb_build_object('target','event','target_id',pg_temp.id(203),'stars',3,'comment',''),
 jsonb_build_object('target','lesson','target_id',pg_temp.id(163),'stars',5)),'export traz as avaliações do titular e nenhuma de outra pessoa');
select pg_temp.ok(not exists(select 1 from jsonb_array_elements(:'exported'::jsonb->'ratings') x
 where (select array_agg(k order by k) from jsonb_object_keys(x) k)<>array['comment','created_at','featured','stars','target','target_id','updated_at']),
 'cada avaliação do export tem alvo, id do alvo, estrelas, comentário, depoimento e datas');
select pg_temp.ok(jsonb_array_length(:'exported'::jsonb->'live_event_joins')=2 and (:'exported'::jsonb->'live_event_joins') @> jsonb_build_array(
 jsonb_build_object('event_id',pg_temp.id(202)),jsonb_build_object('event_id',pg_temp.id(203)))
 and not exists(select 1 from jsonb_array_elements(:'exported'::jsonb->'live_event_joins') x
  where (select array_agg(k order by k) from jsonb_object_keys(x) k)<>array['event_id','first_at']),'export traz só as entradas do titular, com event_id e first_at');

select count(*) as ratings_assertions from ratings_checks;
rollback;
