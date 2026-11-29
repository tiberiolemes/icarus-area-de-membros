\set ON_ERROR_STOP on
begin;

create temporary table plan_listed_checks(name text primary key);
grant insert on plan_listed_checks to anon,authenticated,service_role;
create function pg_temp.ok(condition boolean, label text) returns void language plpgsql as $$
begin
 if condition is distinct from true then raise exception 'FAIL: %', label; end if;
 insert into plan_listed_checks values(label);
end $$;
create function pg_temp.denied(statement text, label text) returns void language plpgsql as $$
declare denied boolean:=false;
begin
 begin execute statement;
 exception when insufficient_privilege or sqlstate 'P0001' or invalid_text_representation then denied:=true;
 end;
 perform pg_temp.ok(denied,label);
end $$;
create function pg_temp.id(n integer) returns uuid language sql immutable as $$
 select ('b1a50000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid
$$;
create function pg_temp.login(n integer) returns void language sql as $$
 select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.id(n),'role','authenticated',
  'aal','aal1','session_id',pg_temp.id(40+n))::text,true)
$$;
create function pg_temp.ids(list jsonb) returns uuid[] language sql immutable as $$
 select coalesce(array_agg((x->>'id')::uuid order by o),'{}') from jsonb_array_elements(list) with ordinality t(x,o)
$$;
create function pg_temp.course(slug text) returns jsonb language sql as $$ select public.app_course(slug) $$;
create function pg_temp.module_plans(slug text,module_slug text) returns jsonb language sql as $$
 select m->'unlock_plans' from jsonb_array_elements(public.app_course(slug)->'modules') m where m->>'slug'=module_slug
$$;
create function pg_temp.module_open(slug text,module_slug text) returns boolean language sql as $$
 select (m->>'can_access')::boolean from jsonb_array_elements(public.app_course(slug)->'modules') m where m->>'slug'=module_slug
$$;

-- 1 admin, 2 aluno sem plano, 3 aluno com o plano avulso, 4 instrutor, 5 moderador.
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
select pg_temp.id(n),'plan-listed-'||n||'@example.test',now(),'{"icarus_server_created":true}',
 jsonb_build_object('full_name','Pessoa fictícia '||n) from generate_series(1,5)n;
set constraints all immediate;
update public.profiles set role='admin' where id=pg_temp.id(1);
update public.profiles set role='instructor' where id=pg_temp.id(4);
update public.profiles set role='moderator' where id=pg_temp.id(5);
insert into auth.sessions(id,user_id,created_at,updated_at,aal)
select pg_temp.id(40+n),pg_temp.id(n),now(),now(),'aal1' from generate_series(1,5)n;

-- 10 assinatura na lista; 11 e 12 avulsos fora da lista; 13 fora da lista e inativo; 14 na lista e inativo; 15 gratuito fora da lista.
insert into public.plans(id,name,slug,price_cents,access_months,active) values(pg_temp.id(10),'Assinatura fictícia','assinatura-listed',58800,12,true);
insert into public.plans(id,name,slug,price_cents,access_months,active,listed,interest_free) values
 (pg_temp.id(12),'Avulso premium fictício','avulso-premium-listed',29700,6,true,false,false),
 (pg_temp.id(11),'Avulso fictício','avulso-listed',19700,12,true,false,true),
 (pg_temp.id(13),'Avulso antigo fictício','avulso-antigo-listed',9900,12,false,false,false),
 (pg_temp.id(14),'Inativo na lista fictício','inativo-listed',9900,12,false,true,false),
 (pg_temp.id(15),'Cortesia fictícia','cortesia-listed',0,12,true,false,false);
select pg_temp.ok((select listed from public.plans where id=pg_temp.id(10)),'plano novo nasce na lista');
insert into public.subscriptions(user_id,plan_id,ends_at,source) values(pg_temp.id(3),pg_temp.id(11),now()+interval '1 year','courtesy');

-- Curso por planos, curso por assinatura e curso de membros com um módulo por plano.
insert into public.courses(id,slug,title,status,access_mode,plan_ids) values
 (pg_temp.id(20),'curso-avulso-listed','Curso avulso fictício','published','plans',array[pg_temp.id(12),pg_temp.id(11),pg_temp.id(13),pg_temp.id(15)]),
 (pg_temp.id(21),'curso-assinatura-listed','Curso de assinatura fictício','published','subscribers','{}'),
 (pg_temp.id(22),'curso-aberto-listed','Curso aberto fictício','published','members','{}'),
 (pg_temp.id(23),'curso-inativo-listed','Curso de plano inativo fictício','published','plans',array[pg_temp.id(13)]);
insert into public.modules(id,course_id,slug,title,status,access_mode,plan_ids) values
 (pg_temp.id(30),pg_temp.id(20),'modulo','Módulo herdado','published','inherit','{}'),
 (pg_temp.id(31),pg_temp.id(22),'livre','Módulo livre','published','inherit','{}'),
 (pg_temp.id(32),pg_temp.id(22),'extra','Módulo extra','published','plans',array[pg_temp.id(11)]);
insert into public.sections(id,module_id,title,status) values(pg_temp.id(51),pg_temp.id(32),'Seção extra','published');
insert into public.lessons(id,section_id,slug,title,status) values(pg_temp.id(52),pg_temp.id(51),'aula-extra','Aula extra','published');

select pg_temp.ok(has_function_privilege('anon','public.app_public_context(text)','execute')
 and has_function_privilege('authenticated','public.app_public_context(text)','execute')
 and obj_description('public.app_public_context(text)'::regprocedure,'pg_proc') like 'anon-ok:%'
 and to_regprocedure('public.app_public_context()') is null,'contexto público aceita o plano pedido com os mesmos grants');
select pg_temp.ok(not has_function_privilege('anon','public.app_bootstrap()','execute')
 and has_function_privilege('authenticated','public.app_bootstrap()','execute')
 and not has_function_privilege('anon','public.app_course(text)','execute')
 and has_function_privilege('authenticated','public.app_course(text)','execute')
 and not has_function_privilege('anon','public.app_admin_save(text,uuid,jsonb)','execute')
 and has_function_privilege('authenticated','public.app_admin_save(text,uuid,jsonb)','execute')
 and not has_function_privilege('service_role','public.app_admin_save(text,uuid,jsonb)','execute')
 and not has_function_privilege('anon','public.app_admin_commercial(text,text,integer,text,text,text)','execute')
 and has_function_privilege('authenticated','public.app_admin_commercial(text,text,integer,text,text,text)','execute'),'funções recriadas com os mesmos grants');
select pg_temp.ok(not has_function_privilege('anon','app_private.unlock_plans(uuid,boolean,text,uuid[])','execute')
 and not has_function_privilege('authenticated','app_private.unlock_plans(uuid,boolean,text,uuid[])','execute')
 and not has_function_privilege('service_role','app_private.unlock_plans(uuid,boolean,text,uuid[])','execute'),'planos que liberam ficam só no servidor');

set local role anon;
select pg_temp.ok(pg_temp.ids(public.app_public_context()->'plans')=array[pg_temp.id(10)],'lista pública só com o plano ativo na lista');
select pg_temp.ok(pg_temp.ids(public.app_public_context('avulso-listed')->'plans') @> array[pg_temp.id(11),pg_temp.id(10)]
 and not pg_temp.ids(public.app_public_context('avulso-listed')->'plans') && array[pg_temp.id(12),pg_temp.id(13),pg_temp.id(15)],'link pelo endereço traz o plano fora da lista e nenhum outro oculto');
select pg_temp.ok(pg_temp.ids(public.app_public_context(pg_temp.id(12)::text)->'plans') @> array[pg_temp.id(12)]
 and not pg_temp.ids(public.app_public_context(pg_temp.id(12)::text)->'plans') && array[pg_temp.id(11)],'link pelo id traz o plano fora da lista');
select pg_temp.ok(not pg_temp.ids(public.app_public_context('avulso-antigo-listed')->'plans') && array[pg_temp.id(13)]
 and not pg_temp.ids(public.app_public_context(pg_temp.id(14)::text)->'plans') && array[pg_temp.id(14)],'link de plano inativo não traz o plano, dentro ou fora da lista');
reset role;

select pg_temp.login(2);
set local role authenticated;
select pg_temp.ok(pg_temp.ids(public.app_bootstrap()->'plans')=array[pg_temp.id(10)],'aluno recebe só os planos ativos na lista');
select pg_temp.ok(pg_temp.ids(public.app_public_context()->'plans')=array[pg_temp.id(10)],'contexto do aluno sem o plano fora da lista');
select pg_temp.ok((select (c->'course'->>'can_access')::boolean=false
  and pg_temp.ids(c->'course'->'unlock_plans')=array[pg_temp.id(11),pg_temp.id(12)]
  and c->'course'->'unlock_plans'->0=jsonb_build_object('id',pg_temp.id(11),'slug','avulso-listed','name','Avulso fictício','price_cents',19700,'access_months',12,'interest_free',true)
  from pg_temp.course('curso-avulso-listed') c),'curso bloqueado traz os planos ativos com preço que o liberam, do mais barato ao mais caro');
select pg_temp.ok(pg_temp.module_plans('curso-avulso-listed','modulo')='[]'::jsonb,'módulo herdado de curso bloqueado não repete os planos');
select pg_temp.ok(pg_temp.course('curso-assinatura-listed')->'course'->'unlock_plans'='[]'::jsonb,'curso por assinatura não lista planos');
select pg_temp.ok(pg_temp.course('curso-inativo-listed')->'course'->'unlock_plans'='[]'::jsonb,'curso liberado só por plano inativo não lista planos');
select pg_temp.ok(pg_temp.course('curso-aberto-listed')->'course'->'unlock_plans'='[]'::jsonb
 and pg_temp.module_plans('curso-aberto-listed','livre')='[]'::jsonb
 and pg_temp.ids(pg_temp.module_plans('curso-aberto-listed','extra'))=array[pg_temp.id(11)],'módulo com planos próprios traz os planos que o liberam');
reset role;

select pg_temp.login(3);
set local role authenticated;
select pg_temp.ok((select (c->'course'->>'can_access')::boolean and c->'course'->'unlock_plans'='[]'::jsonb from pg_temp.course('curso-avulso-listed') c)
 and pg_temp.module_plans('curso-aberto-listed','extra')='[]'::jsonb,'quem já tem acesso não recebe planos');
select pg_temp.ok(pg_temp.ids(public.app_bootstrap()->'plans')=array[pg_temp.id(10)],'assinante do plano fora da lista também não o vê na lista');
reset role;

select pg_temp.login(5);
set local role authenticated;
select pg_temp.ok((select (c->'course'->>'can_access')::boolean=false and c->'course'->'unlock_plans'='[]'::jsonb from pg_temp.course('curso-avulso-listed') c)
 and pg_temp.module_plans('curso-aberto-listed','extra')='[]'::jsonb,'equipe sem acesso não recebe planos para comprar');
select pg_temp.ok(pg_temp.module_open('curso-aberto-listed','extra') is false
 and not public.app_lesson(pg_temp.id(52)) @> '{"can_access":true}','moderador sem plano segue sem o módulo, como nas aulas dele');
select pg_temp.ok(pg_temp.ids(public.app_bootstrap()->'plans') @> array[pg_temp.id(10),pg_temp.id(11),pg_temp.id(12),pg_temp.id(15)]
 and not pg_temp.ids(public.app_bootstrap()->'plans') && array[pg_temp.id(13),pg_temp.id(14)],'moderador escolhe planos fora da lista nas regras de acesso');
reset role;

select pg_temp.login(4);
set local role authenticated;
select pg_temp.ok(pg_temp.course('curso-avulso-listed')->'course'->'unlock_plans'='[]'::jsonb
 and pg_temp.module_plans('curso-aberto-listed','extra')='[]'::jsonb,'instrutor não recebe planos para comprar');
select pg_temp.ok(pg_temp.module_open('curso-aberto-listed','extra') and pg_temp.module_plans('curso-aberto-listed','extra')='[]'::jsonb
 and public.app_lesson(pg_temp.id(52)) @> '{"can_access":true}','instrutor abre o módulo com planos próprios, como abre as aulas, sem planos para comprar');
select pg_temp.ok(pg_temp.ids(public.app_bootstrap()->'plans') @> array[pg_temp.id(11),pg_temp.id(12)],'instrutor escolhe planos fora da lista nas regras de acesso');
reset role;

select pg_temp.login(1);
set local role authenticated;
select pg_temp.ok(pg_temp.course('curso-avulso-listed')->'course'->'unlock_plans'='[]'::jsonb
 and pg_temp.module_plans('curso-aberto-listed','extra')='[]'::jsonb,'admin não recebe planos para comprar');
select pg_temp.ok(pg_temp.module_open('curso-aberto-listed','extra') and pg_temp.module_plans('curso-aberto-listed','extra')='[]'::jsonb
 and public.app_lesson(pg_temp.id(52)) @> '{"can_access":true}','admin abre o módulo com planos próprios, como abre as aulas, sem planos para comprar');
select pg_temp.ok(pg_temp.ids(public.app_public_context()->'plans')=array[pg_temp.id(10)],'contexto público do admin também sem o plano fora da lista');
select pg_temp.ok((public.app_admin_save('plans',null,'{"name":"Plano novo","slug":"plano-novo-listed","price_cents":10000,"access_months":12,"benefits":[],"active":true}')->>'id') is not null,'admin cria plano sem informar a lista');
select pg_temp.ok(public.app_admin_save('plans',pg_temp.id(10),'{"listed":false}') is not null,'admin tira o plano da lista');
select pg_temp.denied(format('select public.app_admin_save(%L,%L,%L)','plans',pg_temp.id(10),'{"listed":"sim"}'),'texto no lugar de booleano é recusado');
-- Só o 14 continua na lista entre os fictícios; o 11 é o único sem juros.
select pg_temp.ok((select count(*)=6 and bool_and((p->>'listed')::boolean=(p->>'id'=pg_temp.id(14)::text))
   and bool_and((p->>'interest_free')::boolean=(p->>'id'=pg_temp.id(11)::text))
  from jsonb_array_elements(public.app_admin_commercial('plans','fictí')->'items') p),'painel de planos lê a lista e o sem juros de cada plano');
reset role;
select pg_temp.ok((select not listed from public.plans where id=pg_temp.id(10)),'plano fora da lista gravado');
select pg_temp.ok((select listed from public.plans where slug='plano-novo-listed'),'plano criado pelo painel nasce na lista');

select pg_temp.login(2);
set local role authenticated;
select pg_temp.denied(format('select public.app_admin_save(%L,%L,%L)','plans',pg_temp.id(10),'{"listed":true}'),'aluno não muda a lista');
select pg_temp.ok(not pg_temp.ids(public.app_bootstrap()->'plans') && array[pg_temp.id(10)],'plano tirado da lista some da lista do aluno');
reset role;
select pg_temp.ok((select not listed from public.plans where id=pg_temp.id(10)),'tentativa do aluno não muda a lista');

-- Contratos fictícios só nesta transação revertida, para exercitar a reserva do checkout.
update public.legal_versions set published=false where published;
insert into public.legal_versions(id,kind,version,title,body,published,demo) values
 (pg_temp.id(60),'terms','test-listed','Contrato fictício','Texto fictício para a transação revertida.',true,false),
 (pg_temp.id(61),'privacy','test-listed','Privacidade fictícia','Texto fictício para a transação revertida.',true,false);
set local role service_role;
select pg_temp.ok((public.app_checkout_begin(null,pg_temp.id(11),'plan-listed-attempt-01','PIX',1,'{"name":"Comprador fictício","email":"plan-listed-buyer@example.test","document":"00000000000"}',
 array[pg_temp.id(60),pg_temp.id(61)],false,repeat('a',64),'sandbox')->>'create_gateway')::boolean,'checkout reserva plano ativo fora da lista');
select pg_temp.ok((public.app_checkout_begin(null,pg_temp.id(10),'plan-listed-attempt-02','PIX',1,'{"name":"Comprador fictício","email":"plan-listed-buyer@example.test","document":"00000000000"}',
 array[pg_temp.id(60),pg_temp.id(61)],false,repeat('b',64),'sandbox')->>'create_gateway')::boolean,'checkout reserva plano tirado da lista pelo painel');
select pg_temp.denied(format('select public.app_checkout_begin(null,%L,%L,%L,1,%L,array[%L,%L]::uuid[],false,%L,%L)',pg_temp.id(13),'plan-listed-attempt-03','PIX',
 '{"name":"Comprador fictício","email":"plan-listed-buyer@example.test","document":"00000000000"}',pg_temp.id(60),pg_temp.id(61),repeat('c',64),'sandbox'),'checkout recusa plano inativo fora da lista');
select pg_temp.denied(format('select public.app_checkout_begin(null,%L,%L,%L,1,%L,array[%L,%L]::uuid[],false,%L,%L)',pg_temp.id(14),'plan-listed-attempt-04','PIX',
 '{"name":"Comprador fictício","email":"plan-listed-buyer@example.test","document":"00000000000"}',pg_temp.id(60),pg_temp.id(61),repeat('d',64),'sandbox'),'checkout recusa plano inativo na lista');
reset role;

select count(*) as plan_listed_assertions from plan_listed_checks;
rollback;
