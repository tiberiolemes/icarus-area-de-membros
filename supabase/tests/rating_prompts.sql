\set ON_ERROR_STOP on
begin;

create temporary table rating_prompts_checks(name text primary key);
grant insert on rating_prompts_checks to authenticated,service_role;
create function pg_temp.ok(condition boolean, label text) returns void language plpgsql as $$
begin
 if condition is distinct from true then raise exception 'FAIL: %', label; end if;
 insert into rating_prompts_checks values(label);
end $$;
-- expected é a mensagem exata da recusa ou 'permission' para falta de privilégio.
create function pg_temp.denied(statement text, label text, expected text) returns void language plpgsql as $$
declare denied boolean:=false;
begin
 begin execute statement;
 exception when insufficient_privilege then denied:=expected='permission';
 when sqlstate 'P0001' then denied:=sqlerrm=expected;
 end;
 perform pg_temp.ok(denied,label);
end $$;
create function pg_temp.id(n integer) returns uuid language sql immutable as $$
 select ('29000300-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid
$$;
create function pg_temp.login(n integer) returns void language plpgsql as $$
begin
 perform set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.id(n),'role','authenticated','aal','aal2','session_id',pg_temp.id(40+n))::text,true);
end $$;
-- Convite resumido em tipo e alvo, para comparar sem repetir o objeto inteiro.
create function pg_temp.prompt() returns text language sql as $$
 select coalesce((select p->>'kind'||':'||(p->>'id') from public.app_rating_prompt() p where p is not null),'null')
$$;

-- Tabela fechada; as duas RPCs só para authenticated.
select pg_temp.ok((select relrowsecurity from pg_class where oid='public.rating_prompt_dismissals'::regclass),'RLS ligada em rating_prompt_dismissals');
select pg_temp.ok(not exists(select 1 from unnest(array['anon','authenticated','service_role']) r
 where has_table_privilege(r,'public.rating_prompt_dismissals','select,insert,update,delete')),'anon, authenticated e service_role sem privilégio na tabela');
select pg_temp.ok(not exists(select 1 from unnest(array['public.app_rating_prompt()','public.app_rating_prompt_dismiss(text,uuid)']::regprocedure[]) f
 where has_function_privilege('anon',f,'execute') or has_function_privilege('service_role',f,'execute') or not has_function_privilege('authenticated',f,'execute')),
 'app_rating_prompt e app_rating_prompt_dismiss só para authenticated');

insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
 (pg_temp.id(1),'prompts-member@example.test',now(),'{"icarus_server_created":true}','{"full_name":"Aluno fictício"}'),
 (pg_temp.id(2),'prompts-admin@example.test',now(),'{"icarus_server_created":true}','{"full_name":"Admin fictício"}');
set constraints all immediate;
update public.profiles set role='admin' where id=pg_temp.id(2);
insert into auth.sessions(id,user_id,created_at,updated_at,aal) values
 (pg_temp.id(41),pg_temp.id(1),now(),now(),'aal2'),(pg_temp.id(42),pg_temp.id(2),now(),now(),'aal2');

-- Curso A e curso D com 10 aulas; curso B do plano com 1 aula; curso E com 3 obrigatórias e 1 bônus; curso F só com bônus.
insert into public.plans(id,name,slug,price_cents,access_months,active) values(pg_temp.id(10),'Plano fictício','plano-convites',0,1,true);
insert into public.subscriptions(user_id,plan_id,starts_at,ends_at,source) values(pg_temp.id(1),pg_temp.id(10),now()-interval '1 day',now()+interval '1 day','courtesy');
insert into public.courses(id,slug,title,status,access_mode,plan_ids) values
 (pg_temp.id(100),'curso-a','Curso A','published','members','{}'),
 (pg_temp.id(300),'curso-d','Curso D','published','members','{}'),
 (pg_temp.id(160),'curso-b','Curso B','published','plans',array[pg_temp.id(10)]),
 (pg_temp.id(400),'curso-e','Curso E','published','members','{}'),
 (pg_temp.id(500),'curso-f','Curso F','published','members','{}');
insert into public.modules(id,course_id,slug,title,status) values
 (pg_temp.id(101),pg_temp.id(100),'modulo-a','Módulo','published'),(pg_temp.id(301),pg_temp.id(300),'modulo-d','Módulo','published'),
 (pg_temp.id(161),pg_temp.id(160),'modulo-b','Módulo','published'),(pg_temp.id(401),pg_temp.id(400),'modulo-e','Módulo','published'),
 (pg_temp.id(501),pg_temp.id(500),'modulo-f','Módulo','published');
insert into public.sections(id,module_id,title,status) values
 (pg_temp.id(102),pg_temp.id(101),'Seção','published'),(pg_temp.id(302),pg_temp.id(301),'Seção','published'),(pg_temp.id(162),pg_temp.id(161),'Seção','published'),
 (pg_temp.id(402),pg_temp.id(401),'Seção','published');
insert into public.sections(id,module_id,title,status,is_bonus,order_index) values
 (pg_temp.id(403),pg_temp.id(401),'Bônus','published',true,1),(pg_temp.id(502),pg_temp.id(501),'Bônus','published',true,0);
insert into public.lessons(id,section_id,slug,title,status,type,order_index)
 select pg_temp.id(110+n),pg_temp.id(102),'aula-a-'||n,'Aula '||n,'published','text',n from generate_series(0,9) n
 union all select pg_temp.id(310+n),pg_temp.id(302),'aula-d-'||n,'Aula '||n,'published','text',n from generate_series(0,9) n
 union all select pg_temp.id(163),pg_temp.id(162),'aula-b','Aula do plano','published','text',0
 union all select pg_temp.id(410+n),pg_temp.id(402),'aula-e-'||n,'Aula '||n,'published','text',n from generate_series(0,2) n
 union all select pg_temp.id(413),pg_temp.id(403),'aula-e-bonus','Aula bônus','published','text',0
 union all select pg_temp.id(510),pg_temp.id(502),'aula-f-bonus','Aula bônus','published','text',0;
select pg_temp.ok((select required_lesson_ids from public.courses where id=pg_temp.id(400))=array[pg_temp.id(410),pg_temp.id(411),pg_temp.id(412)]
 and (select required_lesson_ids from public.courses where id=pg_temp.id(500))='{}','obrigatórias do curso E sem a bônus e curso F sem obrigatórias');

-- Encontros terminados há 1 dia, 2 dias e 8 dias, em andamento, em rascunho e sem presença.
insert into public.live_events(id,title,guest,starts_at,duration_minutes,meeting_url,access_mode,status) values
 (pg_temp.id(200),'Encontro de anteontem','Convidado',now()-interval '2 days 1 hour',60,'https://meet.google.com/aab-bbcd-eee','members','published'),
 (pg_temp.id(201),'Encontro de ontem','Convidado',now()-interval '1 day 1 hour',60,'https://meet.google.com/aab-bbcd-eee','members','published'),
 (pg_temp.id(202),'Encontro antigo','Convidado',now()-interval '8 days 1 hour',60,'https://meet.google.com/aab-bbcd-eee','members','published'),
 (pg_temp.id(203),'Encontro ao vivo','Convidado',now()-interval '10 minutes',60,'https://meet.google.com/aab-bbcd-eee','members','published'),
 (pg_temp.id(204),'Encontro em rascunho','Convidado',now()-interval '3 hours',60,'https://meet.google.com/aab-bbcd-eee','members','draft'),
 (pg_temp.id(205),'Encontro sem presença','Convidado',now()-interval '3 hours',60,'https://meet.google.com/aab-bbcd-eee','members','published');

set local role authenticated;
select pg_temp.login(2);
select pg_temp.ok(public.app_rating_prompt() is null,'admin recebe null');
select pg_temp.denied($q$select public.app_rating_prompt_dismiss('course_30',pg_temp.id(100))$q$,'admin não dispensa','Somente alunos avaliam.');
select pg_temp.login(1);
select pg_temp.denied('select * from public.rating_prompt_dismissals','aluno sem select na tabela','permission');
select pg_temp.ok(public.app_rating_prompt() is null,'sem progresso devolve null');
select pg_temp.denied($q$select public.app_rating_prompt_dismiss('podcast',pg_temp.id(100))$q$,'tipo fora da lista recusado','Operação não permitida.');
select pg_temp.denied($q$select public.app_rating_prompt_dismiss('course_30',null)$q$,'alvo nulo recusado','Operação não permitida.');

-- Curso A: 2 de 10 aulas não convida, 3 de 10 convida aos 30%.
reset role;
insert into public.lesson_progress(user_id,lesson_id,completed_at) select pg_temp.id(1),pg_temp.id(110+n),now() from generate_series(0,1) n;
set local role authenticated;
select pg_temp.ok(public.app_rating_prompt() is null,'2 de 10 aulas devolve null');
reset role;
insert into public.lesson_progress(user_id,lesson_id,completed_at) values(pg_temp.id(1),pg_temp.id(112),now());
set local role authenticated;
select pg_temp.ok(public.app_rating_prompt()=jsonb_build_object('kind','course_30','target','course','id',pg_temp.id(100),'title','Curso A','rating',null),
 '30% devolve course_30 com kind, target, id, title e rating nulo');
-- Pular duas vezes, como duas abas, não falha.
select public.app_rating_prompt_dismiss('course_30',pg_temp.id(100)),public.app_rating_prompt_dismiss('course_30',pg_temp.id(100));
select pg_temp.ok(public.app_rating_prompt() is null,'depois de pular, o marco de 30% não volta');

-- O aluno avalia pelo botão do curso e depois conclui as aulas que faltam.
select pg_temp.ok(public.app_rate('course',pg_temp.id(100),4,'Bom curso.')->'first'='true','avaliação aos 30% pelo botão');
reset role;
update public.ratings set created_at=now()-interval '1 hour',updated_at=now()-interval '1 hour' where user_id=pg_temp.id(1) and course_id=pg_temp.id(100);
insert into public.lesson_progress(user_id,lesson_id,completed_at) select pg_temp.id(1),pg_temp.id(110+n),now() from generate_series(3,8) n;
set local role authenticated;
select pg_temp.ok(public.app_rating_prompt() is null,'9 de 10 aulas, já avaliado, devolve null');
reset role;
insert into public.lesson_progress(user_id,lesson_id,completed_at) values(pg_temp.id(1),pg_temp.id(119),now());
set local role authenticated;
select public.app_rating_prompt() as done_prompt \gset
select pg_temp.ok((:'done_prompt'::jsonb-'rating')=jsonb_build_object('kind','course_done','target','course','id',pg_temp.id(100),'title','Curso A')
 and :'done_prompt'::jsonb->'rating' @> '{"stars":4,"comment":"Bom curso.","featured":false}'
 and (select array_agg(k order by k) from jsonb_object_keys(:'done_prompt'::jsonb->'rating') k)=array['comment','featured','stars','updated_at'],
 'concluir tudo devolve course_done com a nota antiga preenchida');
select pg_temp.ok(public.app_rate('course',pg_temp.id(100),5,null)->'first'='false','atualizar a nota pelo convite');
select pg_temp.ok(public.app_rating_prompt() is null,'atualizar a nota some com o convite');

-- Curso B, do plano: concluído sem avaliação convida com rating nulo, só com acesso atual, e pular não traz o de 30%.
reset role;
insert into public.lesson_progress(user_id,lesson_id,completed_at) values(pg_temp.id(1),pg_temp.id(163),now());
set local role authenticated;
select pg_temp.ok(public.app_rating_prompt()=jsonb_build_object('kind','course_done','target','course','id',pg_temp.id(160),'title','Curso B','rating',null),
 'curso concluído sem avaliação devolve course_done com rating nulo');
reset role;
update public.subscriptions set revoked_at=now() where user_id=pg_temp.id(1);
set local role authenticated;
select pg_temp.ok(public.app_rating_prompt() is null,'sem acesso atual ao curso não há convite');
reset role;
update public.subscriptions set revoked_at=null where user_id=pg_temp.id(1);
set local role authenticated;
select pg_temp.ok(pg_temp.prompt()='course_done:'||pg_temp.id(160),'com o acesso de volta o convite volta');
select public.app_rating_prompt_dismiss('course_done',pg_temp.id(160));
select pg_temp.ok(public.app_rating_prompt() is null,'pular a conclusão não traz o convite de 30% do mesmo curso');

-- Curso B ganha uma aula obrigatória depois do pular: o progresso cai abaixo de 100% e os 30% não voltam.
reset role;
insert into public.lessons(id,section_id,slug,title,status,type,order_index) values(pg_temp.id(164),pg_temp.id(162),'aula-b-nova','Aula nova','published','text',1);
set local role authenticated;
select pg_temp.ok(public.app_rating_prompt() is null,'pular a conclusão também cala os 30% depois que o curso ganha aula');

-- Curso E: concluir as obrigatórias sem a aula bônus é a conclusão; a bônus depois da avaliação não pede de novo.
reset role;
insert into public.lesson_progress(user_id,lesson_id,completed_at) select pg_temp.id(1),pg_temp.id(410+n),now()-interval '2 hours' from generate_series(0,2) n;
set local role authenticated;
select pg_temp.ok(public.app_rating_prompt()=jsonb_build_object('kind','course_done','target','course','id',pg_temp.id(400),'title','Curso E','rating',null),
 'obrigatórias concluídas sem a aula bônus devolve course_done');
select pg_temp.ok(public.app_rate('course',pg_temp.id(400),4)->'first'='true','avaliar o curso E pelo convite');
reset role;
update public.ratings set updated_at=now()-interval '1 hour' where user_id=pg_temp.id(1) and course_id=pg_temp.id(400);
insert into public.lesson_progress(user_id,lesson_id,completed_at) values(pg_temp.id(1),pg_temp.id(413),now());
set local role authenticated;
select pg_temp.ok(public.app_rating_prompt() is null,'concluir a aula bônus depois da avaliação não convida de novo');

-- Curso F, só com aula bônus: sem obrigatórias nunca é conclusão, e o convite é o de 30%.
reset role;
insert into public.lesson_progress(user_id,lesson_id,completed_at) values(pg_temp.id(1),pg_temp.id(510),now());
set local role authenticated;
select pg_temp.ok(pg_temp.prompt()='course_30:'||pg_temp.id(500),'curso sem aulas obrigatórias nunca devolve course_done');
select public.app_rating_prompt_dismiss('course_30',pg_temp.id(500));

-- Curso D aos 30% fica pendente enquanto os encontros têm prioridade.
reset role;
insert into public.lesson_progress(user_id,lesson_id,completed_at) select pg_temp.id(1),pg_temp.id(310+n),now() from generate_series(0,2) n;
insert into public.live_event_rsvps(event_id,user_id) values
 (pg_temp.id(200),pg_temp.id(1)),(pg_temp.id(202),pg_temp.id(1)),(pg_temp.id(203),pg_temp.id(1)),(pg_temp.id(204),pg_temp.id(1));
insert into public.live_event_joins(event_id,user_id) values(pg_temp.id(201),pg_temp.id(1));
set local role authenticated;
select pg_temp.ok(public.app_rating_prompt()=jsonb_build_object('kind','event','target','event','id',pg_temp.id(201),'title','Encontro de ontem','rating',null),
 'encontro recente com presença tem prioridade, o mais recente primeiro, e link pedido conta');
reset role;
update app_private.installation_modules set enabled=false where key='live_events';
set local role authenticated;
select pg_temp.ok(pg_temp.prompt()='course_30:'||pg_temp.id(300),'Encontros desligado não convida para encontro nem falha');
reset role;
update app_private.installation_modules set enabled=true where key='live_events';
set local role authenticated;
select pg_temp.ok(public.app_rate('event',pg_temp.id(201),5)->'first'='true','avaliar o encontro do convite');
select pg_temp.ok(pg_temp.prompt()='event:'||pg_temp.id(200),'avaliado, vem o próximo encontro com presença');
select public.app_rating_prompt_dismiss('event',pg_temp.id(200));
select pg_temp.ok(pg_temp.prompt()='course_30:'||pg_temp.id(300),'pulado, encontro antigo, ao vivo e em rascunho não convidam e vem o curso');
select pg_temp.ok(public.app_rate('course',pg_temp.id(300),3)->'first'='true','o convite de 30% aceita a avaliação');
select pg_temp.ok(public.app_rating_prompt() is null,'sem pendências devolve null');

-- Dispensa de outra pessoa ou de outro tipo não esconde o convite.
reset role;
insert into public.lesson_progress(user_id,lesson_id,completed_at) select pg_temp.id(1),pg_temp.id(310+n),now() from generate_series(3,9) n;
insert into public.rating_prompt_dismissals(user_id,kind,target_id) values(pg_temp.id(2),'course_done',pg_temp.id(300)),(pg_temp.id(1),'course_30',pg_temp.id(300));
update public.ratings set updated_at=now()-interval '1 hour' where user_id=pg_temp.id(1) and course_id=pg_temp.id(300);
set local role authenticated;
select pg_temp.ok(pg_temp.prompt()='course_done:'||pg_temp.id(300),'dispensa de outra pessoa ou do marco de 30% não esconde a conclusão');
reset role;
select pg_temp.ok((select count(*) from public.rating_prompt_dismissals where user_id=pg_temp.id(1))=5,'uma linha por aluno, tipo e alvo');

select count(*) as rating_prompts_assertions from rating_prompts_checks;
rollback;
