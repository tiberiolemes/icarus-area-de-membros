\set ON_ERROR_STOP on
begin;

create temporary table portal_settings_checks(name text primary key);
grant insert on portal_settings_checks to anon,authenticated,service_role;
create function pg_temp.ok(condition boolean, label text) returns void language plpgsql as $$
begin
 if condition is distinct from true then raise exception 'FAIL: %', label; end if;
 insert into portal_settings_checks values(label);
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
 select ('b1a70000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid
$$;
create function pg_temp.login(n integer) returns void language sql as $$
 select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.id(n),'role','authenticated',
  'aal','aal1','session_id',pg_temp.id(40+n))::text,true)
$$;
create function pg_temp.audits(p_action text, p_type text) returns bigint language sql as $$
 select count(*) from public.audit_events where action=p_action and target_type=p_type
$$;

-- 1 admin, 2 aluno, 3 instrutor.
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
select pg_temp.id(n),'portal-settings-'||n||'@example.test',now(),'{"icarus_server_created":true}',
 jsonb_build_object('full_name','Pessoa fictícia '||n) from generate_series(1,3)n;
set constraints all immediate;
update public.profiles set role='admin' where id=pg_temp.id(1);
update public.profiles set role='instructor' where id=pg_temp.id(3);
insert into auth.sessions(id,user_id,created_at,updated_at,aal)
select pg_temp.id(40+n),pg_temp.id(n),now(),now(),'aal1' from generate_series(1,3)n;
insert into public.courses(id,slug,title,status) values(pg_temp.id(20),'curso-portal-settings','Curso fictício do portal','published');

select pg_temp.ok((select brand_color='#000000' and not portal_enabled and portal_title='Cursos' and portal_subtitle='' from app_private.installation_brand where singleton),'padrões da instalação');
select pg_temp.ok((select not portal_hidden from public.courses where id=pg_temp.id(20)),'curso novo nasce fora da marcação de esconder');
select pg_temp.ok(app_private.white_contrast('#000000')=21,'contraste do branco sobre o preto é 21');
select pg_temp.ok(app_private.white_contrast('#767676')>=4.5,'#767676 passa no contraste');
select pg_temp.ok(app_private.white_contrast('#777777')<4.5,'#777777 não passa no contraste');
select pg_temp.ok(not app_private.portal_open(),'portal começa fechado');

select pg_temp.ok(not has_function_privilege('anon','public.app_admin_save_brand_color(text)','execute')
 and not has_function_privilege('anon','public.app_admin_save_portal(boolean,text,text)','execute')
 and has_function_privilege('authenticated','public.app_admin_save_brand_color(text)','execute')
 and has_function_privilege('authenticated','public.app_admin_save_portal(boolean,text,text)','execute')
 and not has_function_privilege('service_role','public.app_admin_save_brand_color(text)','execute')
 and not has_function_privilege('service_role','public.app_admin_save_portal(boolean,text,text)','execute'),'RPCs novas só para autenticados');
select pg_temp.ok(not has_function_privilege('anon','app_private.white_contrast(text)','execute')
 and not has_function_privilege('authenticated','app_private.white_contrast(text)','execute')
 and not has_function_privilege('service_role','app_private.white_contrast(text)','execute')
 and not has_function_privilege('anon','app_private.portal_open()','execute')
 and not has_function_privilege('authenticated','app_private.portal_open()','execute')
 and not has_function_privilege('service_role','app_private.portal_open()','execute'),'auxiliares ficam só no servidor');
select pg_temp.ok(has_function_privilege('anon','public.app_public_context(text)','execute')
 and obj_description('public.app_public_context(text)'::regprocedure,'pg_proc') like 'anon-ok:%'
 and not has_function_privilege('anon','public.app_bootstrap()','execute')
 and has_function_privilege('authenticated','public.app_bootstrap()','execute')
 and not has_function_privilege('anon','public.app_admin_save(text,uuid,jsonb)','execute')
 and not has_function_privilege('service_role','public.app_admin_save(text,uuid,jsonb)','execute')
 and not has_function_privilege('anon','public.app_admin_audit(text,integer)','execute')
 and has_function_privilege('authenticated','public.app_admin_audit(text,integer)','execute'),'funções recriadas com os mesmos grants');

set local role anon;
select pg_temp.ok(public.app_public_context()->>'brand_color'='#000000'
 and public.app_public_context()->'portal_enabled'='false'::jsonb
 and not public.app_public_context()?'portal_title'
 and not public.app_public_context()?'portal_subtitle','contexto público com a cor e o interruptor, sem o topo');
select pg_temp.refused($q$select public.app_admin_save_brand_color('#1d4ed8')$q$,'permission denied for function app_admin_save_brand_color','anônimo não salva a cor');
select pg_temp.refused($q$select public.app_admin_save_portal(true,null,null)$q$,'permission denied for function app_admin_save_portal','anônimo não liga o portal');
reset role;

select pg_temp.login(2);
set local role authenticated;
select pg_temp.refused($q$select public.app_admin_save_brand_color('#1d4ed8')$q$,'Operação não permitida.','aluno não salva a cor');
select pg_temp.refused($q$select public.app_admin_save_portal(true,null,null)$q$,'Operação não permitida.','aluno não liga o portal');
reset role;

select pg_temp.login(3);
set local role authenticated;
select pg_temp.refused($q$select public.app_admin_save_brand_color('#1d4ed8')$q$,'Operação não permitida.','instrutor não salva a cor');
select pg_temp.refused($q$select public.app_admin_save_portal(true,null,null)$q$,'Operação não permitida.','instrutor não liga o portal');
reset role;
select pg_temp.ok((select brand_color='#000000' and not portal_enabled from app_private.installation_brand where singleton),'recusas não mudam a instalação');

select pg_temp.login(1);
set local role authenticated;
select pg_temp.ok((select s->>'brand_color'='#000000' and s->'portal_enabled'='false'::jsonb and s->>'portal_title'='Cursos' and s->>'portal_subtitle'=''
 from (select public.app_bootstrap()->'settings' s) x),'bootstrap do admin traz as quatro chaves com os padrões');

-- Cor da marca.
select pg_temp.ok(public.app_admin_save_brand_color(' #1D4ED8 ')='{"brand_color":"#1d4ed8"}','cor aparada e em minúsculas');
reset role;
select pg_temp.ok(pg_temp.audits('save','installation_brand')=1,'cor nova audita uma vez');
set local role authenticated;
select pg_temp.ok(public.app_admin_save_brand_color('#1d4ed8')='{"brand_color":"#1d4ed8"}','repetir a cor devolve a mesma');
reset role;
select pg_temp.ok(pg_temp.audits('save','installation_brand')=1,'repetir a cor não audita');
set local role authenticated;
select pg_temp.refused($q$select public.app_admin_save_brand_color('#777777')$q$,'Escolha uma cor mais escura. O texto branco precisa de contraste de pelo menos 4,5:1.','cor clara recusada pelo contraste');
select pg_temp.refused($q$select public.app_admin_save_brand_color('#FFFFFF')$q$,'Escolha uma cor mais escura. O texto branco precisa de contraste de pelo menos 4,5:1.','branco recusado pelo contraste');
select pg_temp.refused($q$select public.app_admin_save_brand_color('azul')$q$,'Use uma cor no formato #RRGGBB.','nome de cor recusado pelo formato');
select pg_temp.refused($q$select public.app_admin_save_brand_color('#12345')$q$,'Use uma cor no formato #RRGGBB.','código curto recusado pelo formato');
select pg_temp.refused($q$select public.app_admin_save_brand_color(null)$q$,'Use uma cor no formato #RRGGBB.','cor nula recusada pelo formato');
reset role;
select pg_temp.ok((select brand_color='#1d4ed8' from app_private.installation_brand where singleton),'recusas mantêm a cor salva');
set local role anon;
select pg_temp.ok(public.app_public_context()->>'brand_color'='#1d4ed8','contexto público traz a cor salva');
reset role;

-- Portal público.
set local role authenticated;
select pg_temp.ok(public.app_admin_save_portal(true,null,null)='{"enabled":true,"title":"Cursos","subtitle":""}','liga o portal');
reset role;
select pg_temp.ok(pg_temp.audits('enable','portal')=1 and pg_temp.audits('save','portal')=0,'ligar audita a ativação');
select pg_temp.ok(app_private.portal_open(),'portal aberto depois de ligar');
set local role authenticated;
select pg_temp.ok(public.app_admin_save_portal(true,null,null)='{"enabled":true,"title":"Cursos","subtitle":""}','ligar de novo devolve o mesmo');
reset role;
select pg_temp.ok(pg_temp.audits('enable','portal')=1,'ligar de novo não audita');
set local role anon;
select pg_temp.ok(public.app_public_context()->'portal_enabled'='true'::jsonb,'contexto público mostra o portal ligado');
reset role;
set local role authenticated;
select pg_temp.ok(public.app_admin_save_portal(null,'  Escola  ',null)='{"enabled":true,"title":"Escola","subtitle":""}','título aparado');
select pg_temp.ok(public.app_admin_save_portal(null,null,U&'\00A0 Aprenda no seu ritmo \3000')='{"enabled":true,"title":"Escola","subtitle":"Aprenda no seu ritmo"}','frase aparada como o nome da instalação');
reset role;
select pg_temp.ok(pg_temp.audits('save','portal')=2,'cada texto novo audita um salvamento');
set local role authenticated;
select pg_temp.refused($q$select public.app_admin_save_portal(null,'',null)$q$,'Informe o título do topo, com até 80 caracteres.','título vazio recusado');
select pg_temp.refused($q$select public.app_admin_save_portal(null,'   ',null)$q$,'Informe o título do topo, com até 80 caracteres.','título só com espaços recusado');
select pg_temp.refused(format('select public.app_admin_save_portal(null,%L,null)',repeat('x',81)),'Informe o título do topo, com até 80 caracteres.','título com 81 caracteres recusado');
select pg_temp.refused(format('select public.app_admin_save_portal(null,null,%L)',repeat('x',201)),'A frase do topo tem até 200 caracteres.','frase com 201 caracteres recusada');
select pg_temp.refused(format('select public.app_admin_save_portal(false,%L,null)',repeat('x',81)),'Informe o título do topo, com até 80 caracteres.','recusa do título não desliga o portal');
select pg_temp.ok(public.app_admin_save_portal(null,repeat('😀',80),repeat('y',200))=jsonb_build_object('enabled',true,'title',repeat('😀',80),'subtitle',repeat('y',200)),'limites contam pontos de código');
select pg_temp.ok(public.app_admin_save_portal(null,'Escola','')=jsonb_build_object('enabled',true,'title','Escola','subtitle',''),'frase vazia limpa o topo');
reset role;
select pg_temp.ok(pg_temp.audits('save','portal')=4 and pg_temp.audits('disable','portal')=0,'recusas não auditam');
set local role authenticated;
select pg_temp.ok(public.app_admin_save_portal(null,null,null)=jsonb_build_object('enabled',true,'title','Escola','subtitle',''),'tudo nulo mantém o portal');
select pg_temp.ok(public.app_admin_save_portal(null,'Escola','')=jsonb_build_object('enabled',true,'title','Escola','subtitle',''),'textos iguais mantêm o portal');
reset role;
select pg_temp.ok(pg_temp.audits('save','portal')=4 and pg_temp.audits('enable','portal')=1,'sem mudança, sem auditoria');
set local role authenticated;
select pg_temp.ok(public.app_admin_save_portal(false,null,null)=jsonb_build_object('enabled',false,'title','Escola','subtitle',''),'desliga o portal');
reset role;
select pg_temp.ok(pg_temp.audits('disable','portal')=1 and not app_private.portal_open(),'desligar audita a desativação');

-- Esconder do portal público.
select pg_temp.login(1);
set local role authenticated;
select pg_temp.ok((select s->>'portal_title'='Escola' and s->'portal_enabled'='false'::jsonb and s->>'brand_color'='#1d4ed8'
 from (select public.app_bootstrap()->'settings' s) x),'bootstrap do admin traz o que foi salvo');
select pg_temp.ok(public.app_admin_save('courses',pg_temp.id(20),'{"portal_hidden":true}')->>'id'=pg_temp.id(20)::text,'admin esconde o curso do portal');
select pg_temp.ok((public.app_admin_save('courses',null,'{"slug":"curso-novo-portal-settings","title":"Curso novo fictício","portal_hidden":true}')->>'id') is not null,'admin cria curso já escondido');
select pg_temp.ok((select count(*)=1 from jsonb_array_elements(public.app_admin_list('courses','curso-portal-settings')->'items') c where (c->>'portal_hidden')::boolean),'painel lê a marcação do curso');
reset role;
select pg_temp.ok((select portal_hidden from public.courses where id=pg_temp.id(20))
 and (select portal_hidden from public.courses where slug='curso-novo-portal-settings'),'marcação gravada no update e no insert');
select pg_temp.login(3);
set local role authenticated;
select pg_temp.ok(public.app_admin_save('courses',pg_temp.id(20),'{"portal_hidden":false}') is not null,'instrutor também marca o curso, como os outros campos');
reset role;
select pg_temp.ok((select not portal_hidden from public.courses where id=pg_temp.id(20)),'instrutor desfaz a marcação');

-- Auditoria do painel.
select pg_temp.login(1);
set local role authenticated;
select pg_temp.ok((select count(*)=6 and bool_and(e->>'target_label'='Portal público' and e->>'target_type'='portal')
  and count(*) filter (where e->>'action_label'='Ativação')=1 and count(*) filter (where e->>'action_label'='Desativação')=1
  and count(*) filter (where e->>'action_label'='Salvamento')=4
 from jsonb_array_elements(public.app_admin_audit('Portal público')->'items') e),'auditoria lista o portal com o rótulo');
select pg_temp.ok((select count(*)>=1 from jsonb_array_elements(public.app_admin_audit('Marca da instalação')->'items') e where e->>'target_type'='installation_brand'),'auditoria lista a cor como marca da instalação');
reset role;

select count(*) as portal_settings_assertions from portal_settings_checks;
rollback;
