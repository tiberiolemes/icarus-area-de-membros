\set ON_ERROR_STOP on
begin;

create temporary table rating_public_checks(name text primary key);
grant insert on rating_public_checks to authenticated,service_role;
create function pg_temp.ok(condition boolean, label text) returns void language plpgsql as $$
begin
 if condition is distinct from true then raise exception 'FAIL: %', label; end if;
 insert into rating_public_checks values(label);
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
 select ('c0ffee05-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid
$$;
create function pg_temp.login(n integer) returns void language plpgsql as $$
begin
 perform set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.id(n),'role','authenticated','aal','aal2','session_id',pg_temp.id(40+n))::text,true);
end $$;
create function pg_temp.names(result jsonb) returns text[] language sql as $$
 select coalesce(array_agg(x->>'name' order by n),'{}') from jsonb_array_elements(result) with ordinality i(x,n)
$$;
-- A nota do curso nos três lugares que o aluno vê: cartão da vitrine, página do curso e course_json.
create function pg_temp.rating(n integer) returns jsonb language plpgsql as $$
declare card jsonb; page jsonb;
begin
 select x into card from jsonb_array_elements(public.app_catalog_showcase('QA nota')->'items') x where x->>'id'=pg_temp.id(n)::text;
 page:=public.app_course('qa-nota-'||n)->'course';
 if card->'rating' is distinct from page->'rating' then raise exception 'FAIL: cartão % e página % com notas diferentes',card->'rating',page->'rating'; end if;
 return page->'rating';
end $$;

select pg_temp.ok(has_function_privilege('authenticated','public.app_course_testimonials(uuid)','execute')
 and not has_function_privilege('anon','public.app_course_testimonials(uuid)','execute')
 and not has_function_privilege('service_role','public.app_course_testimonials(uuid)','execute')
 and not has_function_privilege('public','public.app_course_testimonials(uuid)','execute'),'depoimentos só para authenticated');
select pg_temp.ok(not exists(select 1 from unnest(array['public','anon','authenticated','service_role']) r
 where has_function_privilege(r,'app_private.course_rating(uuid,uuid)','execute') or has_function_privilege(r,'app_private.course_json(uuid,uuid)','execute')),
 'média e course_json sem execução direta por nenhum papel da API');
select pg_temp.ok(has_function_privilege('authenticated','public.app_catalog_showcase(text,integer,text,text)','execute')
 and not has_function_privilege('anon','public.app_catalog_showcase(text,integer,text,text)','execute')
 and not has_function_privilege('service_role','public.app_catalog_showcase(text,integer,text,text)','execute'),'vitrine mantém os grants');
select pg_temp.ok((select provolatile='s' and prosecdef and proconfig=array['search_path=""'] from pg_proc where oid='app_private.course_json(uuid,uuid)'::regprocedure)
 and (select provolatile='s' and prosecdef and proconfig=array['search_path=""'] from pg_proc where oid='app_private.course_rating(uuid,uuid)'::regprocedure)
 and (select provolatile='v' and prosecdef and proconfig=array['search_path=""'] from pg_proc where oid='public.app_catalog_showcase(text,integer,text,text)'::regprocedure)
 and (select provolatile='v' and prosecdef and proconfig=array['search_path=""'] from pg_proc where oid='public.app_course_testimonials(uuid)'::regprocedure),
 'course_json e a média estáveis, vitrine e depoimentos voláteis, todas security definer com search_path vazio');

-- Sete alunos, uma suspensa, um aluno que virou equipe, uma aluna da demonstração, quem lê, o admin e quem lê na demonstração.
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
 select pg_temp.id(n),'rating-public-'||n||'@example.test',now(),'{"icarus_server_created":true}',jsonb_build_object('full_name',name)
 from (values(1,'Ana Paula Souza'),(2,'Bruno'),(3,'  Carla   de Lima  '),(4,'Diego Ramos'),(5,'Elisa Prado'),(6,'Fábio ávila'),
  (7,'Gabi Nunes'),(8,'Helena Suspensa'),(9,'Igor Equipe'),(10,'Júlia Demo'),(11,'Leitor Aluno'),(12,'Admin fictício'),(13,'Leitor Demo')) v(n,name);
set constraints all immediate;
update public.profiles set role='admin' where id=pg_temp.id(12);
update public.profiles set demo=true where id in (pg_temp.id(10),pg_temp.id(13));
insert into auth.sessions(id,user_id,created_at,updated_at,aal) select pg_temp.id(40+n),pg_temp.id(n),now(),now(),'aal2' from generate_series(1,13) n;

insert into public.courses(id,slug,title,status,access_mode) values
 (pg_temp.id(100),'qa-nota-100','QA nota avaliado','published','members'),
 (pg_temp.id(110),'qa-nota-110','QA nota sem avaliação','published','members'),
 (pg_temp.id(150),'qa-nota-150','QA nota rascunho','draft','members'),
 (pg_temp.id(160),'qa-nota-160','QA nota restrito','published','plans');

-- Quatro avaliações de alunos, mais uma de suspensa, uma de quem virou equipe e uma da demonstração, todas de 1 estrela.
insert into public.ratings(id,user_id,course_id,stars,comment,updated_at) values
 (pg_temp.id(301),pg_temp.id(1),pg_temp.id(100),5,'Curso muito bom.',now()-interval '1 hour'),
 (pg_temp.id(302),pg_temp.id(2),pg_temp.id(100),5,'Aprendi bastante.',now()-interval '2 hours'),
 (pg_temp.id(303),pg_temp.id(3),pg_temp.id(100),4,'Gostei das aulas.',now()-interval '3 hours'),
 (pg_temp.id(304),pg_temp.id(4),pg_temp.id(100),4,'Bom ritmo.',now()-interval '4 hours'),
 (pg_temp.id(308),pg_temp.id(8),pg_temp.id(100),1,'Da suspensa.',now()),
 (pg_temp.id(309),pg_temp.id(9),pg_temp.id(100),1,'De quem virou equipe.',now()),
 (pg_temp.id(310),pg_temp.id(10),pg_temp.id(100),1,'Da demonstração.',now());
update public.profiles set suspended=true where id=pg_temp.id(8);
update public.profiles set role='support' where id=pg_temp.id(9);

set local role authenticated;
select pg_temp.login(11);
select pg_temp.ok(pg_temp.rating(100)='null' and (public.app_course('qa-nota-100')->'course') ? 'rating','4 avaliações de alunos não mostram média');
select pg_temp.ok(pg_temp.rating(110)='null','curso sem avaliação não mostra média');
reset role;
insert into public.ratings(id,user_id,course_id,stars,comment,updated_at) values
 (pg_temp.id(305),pg_temp.id(5),pg_temp.id(100),5,'Recomendo.',now()-interval '5 hours');
set local role authenticated;
select pg_temp.ok(pg_temp.rating(100)='{"average":4.6,"count":5}','a 5ª avaliação mostra média de uma casa e contagem, sem suspensa, equipe nem demonstração');
select pg_temp.ok(pg_temp.rating(110)='null','a média de um curso não vaza para outro');
reset role;
update public.profiles set suspended=true where id=pg_temp.id(5);
set local role authenticated;
select pg_temp.ok(pg_temp.rating(100)='null','aluna suspensa sai da conta e o curso volta a 4 avaliações');
reset role;
update public.profiles set suspended=false where id=pg_temp.id(5);
insert into public.ratings(id,user_id,course_id,stars,comment,updated_at) values
 (pg_temp.id(306),pg_temp.id(6),pg_temp.id(100),3,'Poderia ter mais exemplos.',now()-interval '6 hours'),
 (pg_temp.id(307),pg_temp.id(7),pg_temp.id(100),4,'Valeu a pena.',now()-interval '7 hours');
-- Criadas na ordem inversa da última edição, como quando o convite da conclusão atualiza a nota dos 30%.
update public.ratings set created_at=now()-interval '10 days'+(now()-updated_at)*24 where course_id=pg_temp.id(100);
set local role authenticated;
select pg_temp.ok(pg_temp.rating(100)='{"average":4.3,"count":7}','média arredondada para uma casa (30/7)');
select pg_temp.ok(public.app_course('qa-nota-100')->'course' @> '{"total_lessons":0,"can_access":true,"progress_percent":0}','course_json mantém os outros campos');
select pg_temp.login(13);
select pg_temp.ok(pg_temp.rating(100)='null','quem lê na demonstração só conta a demonstração');

-- Depoimentos: só os marcados, de alunos não suspensos e da mesma demonstração, da última edição mais recente para a mais antiga.
reset role;
update public.ratings set featured=true where course_id=pg_temp.id(100) and id<>pg_temp.id(303);
set local role authenticated;
select pg_temp.login(11);
select public.app_course_testimonials(pg_temp.id(100)) as list \gset
select pg_temp.ok(pg_temp.names(:'list')=array['Ana S.','Bruno','Diego R.','Elisa P.','Fábio Á.','Gabi N.'],
 'só depoimentos marcados de alunos, sem suspensa, equipe nem demonstração, com primeiro nome e inicial do sobrenome');
select pg_temp.ok(:'list'::jsonb->0='{"stars":5,"comment":"Curso muito bom.","name":"Ana S."}'
 and not exists(select 1 from jsonb_array_elements(:'list'::jsonb) x where (select array_agg(k order by k) from jsonb_object_keys(x) k)<>array['comment','name','stars']),
 'cada depoimento traz só estrelas, comentário e nome');
reset role;
update public.ratings set featured=true where id=pg_temp.id(303);
set local role authenticated;
select pg_temp.ok(pg_temp.names(public.app_course_testimonials(pg_temp.id(100)))=array['Ana S.','Bruno','Carla L.','Diego R.','Elisa P.','Fábio Á.'],
 'no máximo 6 depoimentos, o mais antigo fica de fora, e espaços extras no nome não mudam a abreviação');
select pg_temp.ok(public.app_course_testimonials(pg_temp.id(110))='[]','curso sem depoimento devolve lista vazia');
select pg_temp.login(13);
select pg_temp.ok(pg_temp.names(public.app_course_testimonials(pg_temp.id(100)))=array['Júlia D.'],'quem lê na demonstração vê só depoimentos da demonstração');

-- Mesma visibilidade da página do curso: publicado para todos, inclusive restrito; rascunho só para a equipe.
reset role;
insert into public.ratings(id,user_id,course_id,stars,comment,featured) values
 (pg_temp.id(350),pg_temp.id(1),pg_temp.id(150),5,'Do rascunho.',true),
 (pg_temp.id(360),pg_temp.id(1),pg_temp.id(160),4,'Do restrito.',true);
set local role authenticated;
select pg_temp.login(11);
select pg_temp.ok(pg_temp.names(public.app_course_testimonials(pg_temp.id(160)))=array['Ana S.'],'curso publicado restrito mostra depoimentos, como a página do curso');
select pg_temp.denied(format('select public.app_course_testimonials(%L)',pg_temp.id(150)),'aluno não lê depoimentos de rascunho','Curso indisponível.');
select pg_temp.denied(format('select public.app_course_testimonials(%L)',pg_temp.id(999)),'curso inexistente indisponível','Curso indisponível.');
select pg_temp.denied('select public.app_course_testimonials(null)','curso nulo indisponível','Curso indisponível.');
select pg_temp.login(12);
select pg_temp.ok(pg_temp.names(public.app_course_testimonials(pg_temp.id(150)))=array['Ana S.'],'admin vê os depoimentos do rascunho, como a prévia da página');
reset role;

select count(*) as rating_public_assertions from rating_public_checks;
rollback;
