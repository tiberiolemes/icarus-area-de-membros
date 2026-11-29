begin;

-- Plano fora da lista: sai da página de planos e do checkout geral, mas continua vendável pelo link e pelo curso ou módulo que libera.
alter table public.plans add column listed boolean not null default true;

-- Recriada a partir de 202611260013_installation_brand_svg.sql. A lista pública traz só planos ativos na lista;
-- p_plan, o id ou o endereço do link /checkout?plano=, acrescenta esse plano se ele estiver ativo.
drop function public.app_public_context();
create function public.app_public_context(p_plan text default null) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('modules',app_private.modules_json(),'name',(select name from app_private.installation_brand where singleton),'logo_light',(select logo_light from app_private.installation_brand where singleton),'logo_dark',(select logo_dark from app_private.installation_brand where singleton),'icon',(select icon from app_private.installation_brand where singleton),'logo_light_ratio',(select logo_light_ratio from app_private.installation_brand where singleton),'logo_dark_ratio',(select logo_dark_ratio from app_private.installation_brand where singleton),'legal_ready',(select count(distinct kind)=2 from public.legal_versions where published and not demo),'registration_enabled',(select count(distinct kind)=2 from public.legal_versions where published and not demo),
 'legal_versions',coalesce((select jsonb_agg(jsonb_build_object('id',id,'kind',kind,'version',version,'title',title,'body',body,'demo',demo)) from public.legal_versions where published),'[]'::jsonb),'plans',coalesce((select jsonb_agg(to_jsonb(p)-'created_at') from public.plans p where active and (listed or id::text=p_plan or slug=p_plan)),'[]'::jsonb),'onboarding_questions',coalesce((select jsonb_agg(to_jsonb(q) order by order_index,id) from public.onboarding_questions q where active),'[]'::jsonb))
$$;
revoke execute on function public.app_public_context(text) from public, anon, authenticated;
grant execute on function public.app_public_context(text) to anon, authenticated;
comment on function public.app_public_context(text) is 'anon-ok: configuração pública, marca e versões legais, sem segredos';

-- Recriada a partir de 202611260013_installation_brand_svg.sql. O aluno recebe só os planos ativos na lista. Quem edita
-- regras de acesso (admin, instrutor, moderador) recebe também os ativos fora da lista, para marcá-los no curso.
create or replace function public.app_bootstrap() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=app_private.actor(true);oid uuid;begin
 for oid in select o.id from public.orders o join auth.users a on a.id=u and a.email_confirmed_at is not null and lower(a.email)=lower(o.buyer_data->>'email') where o.status='paid' and o.finalized_at is null and (o.user_id is null or o.user_id=u) loop perform app_private.finalize_order(oid,u);end loop;
 return jsonb_build_object('profile',app_private.profile_json(u),'plans',coalesce((select jsonb_agg(to_jsonb(p)-'created_at') from public.plans p where active and (listed or app_private.is_staff(u,array['admin','instructor','moderator']))),'[]'::jsonb),'settings',jsonb_build_object('modules',app_private.modules_json(),'name',(select name from app_private.installation_brand where singleton),'name_revision',(select revision from app_private.installation_brand where singleton),'logo_light',(select logo_light from app_private.installation_brand where singleton),'logo_dark',(select logo_dark from app_private.installation_brand where singleton),'icon',(select icon from app_private.installation_brand where singleton),'logo_light_ratio',(select logo_light_ratio from app_private.installation_brand where singleton),'logo_dark_ratio',(select logo_dark_ratio from app_private.installation_brand where singleton),'terms_url','/termos','privacy_url','/privacidade','onboarding',(select to_jsonb(o)-'singleton' from public.onboarding o limit 1),'onboarding_questions',coalesce((select jsonb_agg(to_jsonb(q) order by order_index,id) from public.onboarding_questions q where active),'[]'::jsonb),'capabilities',jsonb_build_object('checkout',false,'bunny',false)),
 'orders',coalesce((select jsonb_agg(jsonb_build_object('id',id,'plan_id',plan_id,'status',status,'amount_cents',amount_cents,'created_at',created_at,'checkout_url',checkout_url) order by created_at desc) from public.orders where user_id=u),'[]'::jsonb));
end $$;
revoke execute on function public.app_bootstrap() from public, anon, authenticated;
grant execute on function public.app_bootstrap() to authenticated;

-- Recriada a partir de 202611250006_admin_operations.sql. A lista de planos do painel passa a trazer listed e interest_free,
-- que o editor do plano lê. Sem interest_free, o editor abria o sem juros desmarcado e salvar o plano apagava a marcação.
create or replace function public.app_admin_commercial(
 p_entity text,p_query text default '',p_page integer default 1,p_role text default null,p_plan text default null,p_status text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=app_private.require_role(array['admin']); result jsonb; amount numeric; term text:=btrim(p_query);
begin
 if p_page is null or p_page not between 1 and 100000 or p_query is null or length(p_query)>200 then
  perform app_private.fail('Busca inválida.');
 end if;
 case p_entity
 when 'profiles' then
  if (p_role is not null and p_role not in ('admin','instructor','moderator','support','member','staff'))
     or (p_status is not null and p_status not in ('active','suspended'))
     or (p_plan is not null and p_plan<>'none' and p_plan !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$') then
   perform app_private.fail('Filtros inválidos.');
  end if;
  with valid_subscriptions as (
   select user_id,plan_id from public.subscriptions where revoked_at is null and starts_at<=now() and ends_at>now()
  ), filtered as (
   select p.id,p.created_at,p.suspended,exists(select 1 from valid_subscriptions s where s.user_id=p.id) has_plan
   from public.profiles p join auth.users u on u.id=p.id
   where (p_role is null or p_role=p.role or (p_role='staff' and p.role<>'member'))
    and (p_status is null or p.suspended=(p_status='suspended'))
    and (p_plan is null or (p_plan='none' and not exists(select 1 from valid_subscriptions s where s.user_id=p.id))
      or exists(select 1 from valid_subscriptions s where s.user_id=p.id and s.plan_id::text=lower(p_plan)))
    and strpos(lower(concat_ws(' ',p.full_name,p.company->>'name',p.company->>'segment',u.email)),lower(term))>0
  ), rows as (
   select id,created_at from filtered order by created_at desc,id limit 20 offset (p_page-1)*20
  )
  select jsonb_build_object(
   'items',coalesce((select jsonb_agg(jsonb_build_object(
    'id',dto->'id','full_name',dto->'full_name','role',dto->'role','email',dto->'email',
    'suspended',dto->'suspended','company',dto->'company','plan_name',dto->'plan_name','access_ends_at',dto->'access_ends_at'
   ) order by r.created_at desc,r.id) from rows r cross join lateral (select app_private.profile_json(r.id) dto) p),'[]'::jsonb),
   'total',count(*),'metrics',jsonb_build_object('active',count(*) filter(where not suspended),
    'suspended',count(*) filter(where suspended),'with_plan',count(*) filter(where has_plan)),
   'plans',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name) order by name,id) from public.plans),'[]'::jsonb)
  ) into result from filtered;
 when 'plans' then
  with filtered as (
   select id,name,slug,price_cents,access_months,benefits,active,listed,interest_free,created_at
   from public.plans where strpos(lower(name),lower(term))>0
  ), rows as (
   select * from filtered order by created_at desc,id limit 20 offset (p_page-1)*20
  )
  select jsonb_build_object(
   'items',coalesce((select jsonb_agg(to_jsonb(r)-'created_at' order by r.created_at desc,r.id) from rows r),'[]'::jsonb),
   'total',count(*),'metrics',jsonb_build_object('active',count(*) filter(where active),'inactive',count(*) filter(where not active))
  ) into result from filtered;
 when 'orders' then
  if p_status is not null and p_status not in ('paid','pending','refunded','chargeback','expired','cancelled') then
   perform app_private.fail('Situação inválida.');
  end if;
  term:=btrim(regexp_replace(term,'^R[$][[:space:]]*','','i'));
  if term ~ '^([0-9]{1,10}|[0-9]{1,3}([.][0-9]{3}){1,3})(,[0-9]{1,2})?$' then
   amount:=replace(replace(term,'.',''),',','.')::numeric*100;
  end if;
  with filtered as (
   select id,amount_cents,method,status,created_at from public.orders
   where (p_status is null or status=p_status)
    and (term='' or strpos(id::text,lower(term))>0 or amount_cents=amount)
  ), rows as (
   select * from filtered order by created_at desc,id limit 20 offset (p_page-1)*20
  )
  select jsonb_build_object(
   'items',coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc,r.id) from rows r),'[]'::jsonb),
   'total',count(*),'metrics',jsonb_build_object('paid',count(*) filter(where status='paid'),
    'pending',count(*) filter(where status='pending'),'revenue_cents',coalesce(sum(amount_cents) filter(where status='paid'),0))
  ) into result from filtered;
 else perform app_private.fail('Lista indisponível.');
 end case;
 return result||jsonb_build_object('page',p_page,'page_size',20);
end $$;
revoke execute on function public.app_admin_commercial(text,text,integer,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.app_admin_commercial(text,text,integer,text,text,text) to authenticated;

-- Recriada a partir de 202611280006_plan_interest_free.sql. Muda só o ramo de planos, que grava listed.
create or replace function public.app_admin_save(p_entity text,p_id uuid,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=app_private.require_role(app_private.entity_roles(p_entity));id_out uuid:=coalesce(p_id,gen_random_uuid());old_data jsonb;ids uuid[];cid uuid;begin
 case p_entity
 when 'courses' then
  perform app_private.validate_keys(p_data,array['slug','title','description','cover_url','status','access_mode','plan_ids','certificate_enabled','signer_name','signer_title','signature_url']);
  if p_id is not null then select to_jsonb(t) into old_data from public.courses t where id=p_id for update;if old_data is null then perform app_private.fail('Registro indisponível.');end if;end if;
  if p_data->>'status'='archived' or old_data->>'status'='archived' then perform app_private.fail('Use arquivar ou restaurar com confirmação.');end if;
  if p_id is null then
   insert into public.courses(id,slug,title,description,cover_url,status,access_mode,plan_ids,certificate_enabled,signer_name,signer_title,signature_url) values(id_out,coalesce((p_data->>'slug')::text,''),coalesce((p_data->>'title')::text,''),coalesce((p_data->>'description')::text,''),coalesce((p_data->>'cover_url')::text,null),coalesce((p_data->>'status')::text,'draft'),coalesce((p_data->>'access_mode')::text,'subscribers'),coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(p_data->'plan_ids') x),'{}'::uuid[]),coalesce((p_data->>'certificate_enabled')::boolean,false),coalesce((p_data->>'signer_name')::text,''),coalesce((p_data->>'signer_title')::text,''),coalesce((p_data->>'signature_url')::text,null));
  else
   update public.courses set slug=case when p_data?'slug' then (p_data->>'slug')::text else slug end,title=case when p_data?'title' then (p_data->>'title')::text else title end,description=case when p_data?'description' then (p_data->>'description')::text else description end,cover_url=case when p_data?'cover_url' then (p_data->>'cover_url')::text else cover_url end,status=case when p_data?'status' then (p_data->>'status')::text else status end,access_mode=case when p_data?'access_mode' then (p_data->>'access_mode')::text else access_mode end,plan_ids=case when p_data?'plan_ids' then coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(p_data->'plan_ids') x),'{}'::uuid[]) else plan_ids end,certificate_enabled=case when p_data?'certificate_enabled' then (p_data->>'certificate_enabled')::boolean else certificate_enabled end,signer_name=case when p_data?'signer_name' then (p_data->>'signer_name')::text else signer_name end,signer_title=case when p_data?'signer_title' then (p_data->>'signer_title')::text else signer_title end,signature_url=case when p_data?'signature_url' then (p_data->>'signature_url')::text else signature_url end where id=id_out;
  end if;
  if p_data->>'status'='published' then
   if exists(select 1 from public.courses where id=id_out and certificate_enabled and (length(trim(signer_name))<3 or length(trim(signer_title))<2)) then perform app_private.fail('Configure o responsável pelo certificado antes de publicar.');end if;
   perform app_private.refresh_curriculum(id_out);
  end if;
  if exists(select 1 from public.courses t,unnest(t.plan_ids) x where t.id=id_out and not exists(select 1 from public.plans where id=x)) then perform app_private.fail('Plano inválido.');end if;
 when 'modules' then
  perform app_private.validate_keys(p_data,array['course_id','slug','title','order_index','status','access_mode','plan_ids']);
  if p_id is not null then select to_jsonb(t) into old_data from public.modules t where id=p_id for update;if old_data is null then perform app_private.fail('Registro indisponível.');end if;end if;
  if p_id is not null and p_data?'course_id' and (p_data->'course_id') is distinct from (old_data->'course_id') then perform app_private.fail('O vínculo original deve ser preservado.');end if;
  if p_data->>'status'='archived' or old_data->>'status'='archived' then perform app_private.fail('Use arquivar ou restaurar com confirmação.');end if;
  if p_id is null then
   insert into public.modules(id,course_id,slug,title,order_index,status,access_mode,plan_ids) values(id_out,coalesce((p_data->>'course_id')::uuid,null),coalesce((p_data->>'slug')::text,''),coalesce((p_data->>'title')::text,''),coalesce((p_data->>'order_index')::integer,0),coalesce((p_data->>'status')::text,'draft'),coalesce((p_data->>'access_mode')::text,'inherit'),coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(p_data->'plan_ids') x),'{}'::uuid[]));
  else
   update public.modules set course_id=case when p_data?'course_id' then (p_data->>'course_id')::uuid else course_id end,slug=case when p_data?'slug' then (p_data->>'slug')::text else slug end,title=case when p_data?'title' then (p_data->>'title')::text else title end,order_index=case when p_data?'order_index' then (p_data->>'order_index')::integer else order_index end,status=case when p_data?'status' then (p_data->>'status')::text else status end,access_mode=case when p_data?'access_mode' then (p_data->>'access_mode')::text else access_mode end,plan_ids=case when p_data?'plan_ids' then coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(p_data->'plan_ids') x),'{}'::uuid[]) else plan_ids end where id=id_out;
  end if;
  if exists(select 1 from public.modules t,unnest(t.plan_ids) x where t.id=id_out and not exists(select 1 from public.plans where id=x)) then perform app_private.fail('Plano inválido.');end if;
  if exists(select 1 from public.modules m join public.courses c on c.id=m.course_id where m.id=id_out and m.status='published' and c.status='archived') then perform app_private.fail('Curso arquivado.');end if;
 when 'sections' then
  perform app_private.validate_keys(p_data,array['module_id','title','order_index','is_bonus','status']);
  if p_id is not null then select to_jsonb(t) into old_data from public.sections t where id=p_id for update;if old_data is null then perform app_private.fail('Registro indisponível.');end if;end if;
  if p_id is not null and p_data?'module_id' and (p_data->'module_id') is distinct from (old_data->'module_id') then perform app_private.fail('O vínculo original deve ser preservado.');end if;
  if p_data->>'status'='archived' or old_data->>'status'='archived' then perform app_private.fail('Use arquivar ou restaurar com confirmação.');end if;
  if p_id is null then
   insert into public.sections(id,module_id,title,order_index,is_bonus,status) values(id_out,coalesce((p_data->>'module_id')::uuid,null),coalesce((p_data->>'title')::text,''),coalesce((p_data->>'order_index')::integer,0),coalesce((p_data->>'is_bonus')::boolean,false),coalesce((p_data->>'status')::text,'draft'));
  else
   update public.sections set module_id=case when p_data?'module_id' then (p_data->>'module_id')::uuid else module_id end,title=case when p_data?'title' then (p_data->>'title')::text else title end,order_index=case when p_data?'order_index' then (p_data->>'order_index')::integer else order_index end,is_bonus=case when p_data?'is_bonus' then (p_data->>'is_bonus')::boolean else is_bonus end,status=case when p_data?'status' then (p_data->>'status')::text else status end where id=id_out;
  end if;
  if exists(select 1 from public.sections s join public.modules m on m.id=s.module_id where s.id=id_out and s.status='published' and m.status='archived') then perform app_private.fail('Módulo arquivado.');end if;
 when 'lessons' then
  perform app_private.validate_keys(p_data,array['section_id','slug','title','body','type','duration_seconds','video_id','is_preview','is_required','order_index','status']);
  if p_id is not null then select to_jsonb(t) into old_data from public.lessons t where id=p_id for update;if old_data is null then perform app_private.fail('Registro indisponível.');end if;end if;
  if p_id is not null and p_data?'section_id' and (p_data->'section_id') is distinct from (old_data->'section_id') then perform app_private.fail('O vínculo original deve ser preservado.');end if;
  if p_data->>'status'='archived' or old_data->>'status'='archived' then perform app_private.fail('Use arquivar ou restaurar com confirmação.');end if;
  if p_id is null then
   insert into public.lessons(id,section_id,slug,title,body,type,duration_seconds,video_id,is_preview,is_required,order_index,status) values(id_out,coalesce((p_data->>'section_id')::uuid,null),coalesce((p_data->>'slug')::text,''),coalesce((p_data->>'title')::text,''),coalesce((p_data->>'body')::text,''),coalesce((p_data->>'type')::text,'text'),coalesce((p_data->>'duration_seconds')::integer,0),coalesce((p_data->>'video_id')::text,null),coalesce((p_data->>'is_preview')::boolean,false),coalesce((p_data->>'is_required')::boolean,true),coalesce((p_data->>'order_index')::integer,0),coalesce((p_data->>'status')::text,'draft'));
  else
   update public.lessons set section_id=case when p_data?'section_id' then (p_data->>'section_id')::uuid else section_id end,slug=case when p_data?'slug' then (p_data->>'slug')::text else slug end,title=case when p_data?'title' then (p_data->>'title')::text else title end,body=case when p_data?'body' then (p_data->>'body')::text else body end,type=case when p_data?'type' then (p_data->>'type')::text else type end,duration_seconds=case when p_data?'duration_seconds' then (p_data->>'duration_seconds')::integer else duration_seconds end,video_id=case when p_data?'video_id' then (p_data->>'video_id')::text else video_id end,is_preview=case when p_data?'is_preview' then (p_data->>'is_preview')::boolean else is_preview end,is_required=case when p_data?'is_required' then (p_data->>'is_required')::boolean else is_required end,order_index=case when p_data?'order_index' then (p_data->>'order_index')::integer else order_index end,status=case when p_data?'status' then (p_data->>'status')::text else status end where id=id_out;
  end if;
  if exists(select 1 from public.lessons l join public.sections s on s.id=l.section_id where l.id=id_out and l.status='published' and s.status='archived') then perform app_private.fail('Seção arquivada.');end if;
 when 'material_folders' then
  perform app_private.validate_keys(p_data,array['name','parent_id','status','access_mode','plan_ids']);
  if p_id is not null then select to_jsonb(t) into old_data from public.material_folders t where id=p_id for update;if old_data is null then perform app_private.fail('Registro indisponível.');end if;end if;
  if p_id is not null and p_data?'parent_id' and (p_data->'parent_id') is distinct from (old_data->'parent_id') then perform app_private.fail('O vínculo original deve ser preservado.');end if;
  if p_data->>'status'='archived' or old_data->>'status'='archived' then perform app_private.fail('Use arquivar ou restaurar com confirmação.');end if;
  if p_id is null then
   insert into public.material_folders(id,name,parent_id,status,access_mode,plan_ids) values(id_out,coalesce((p_data->>'name')::text,''),coalesce((p_data->>'parent_id')::uuid,null),coalesce((p_data->>'status')::text,'draft'),coalesce((p_data->>'access_mode')::text,'subscribers'),coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(p_data->'plan_ids') x),'{}'::uuid[]));
  else
   update public.material_folders set name=case when p_data?'name' then (p_data->>'name')::text else name end,parent_id=case when p_data?'parent_id' then (p_data->>'parent_id')::uuid else parent_id end,status=case when p_data?'status' then (p_data->>'status')::text else status end,access_mode=case when p_data?'access_mode' then (p_data->>'access_mode')::text else access_mode end,plan_ids=case when p_data?'plan_ids' then coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(p_data->'plan_ids') x),'{}'::uuid[]) else plan_ids end where id=id_out;
  end if;
  if exists(select 1 from public.material_folders t,unnest(t.plan_ids) x where t.id=id_out and not exists(select 1 from public.plans where id=x)) then perform app_private.fail('Plano inválido.');end if;
 when 'materials' then
  perform app_private.validate_keys(p_data,array['name','description','folder_id','lesson_id','lesson_ids','file_type','size_bytes','status','access_mode','plan_ids']);
  if p_id is not null then select to_jsonb(t) into old_data from public.materials t where id=p_id for update;if old_data is null then perform app_private.fail('Registro indisponível.');end if;end if;
  if p_data->>'status'='archived' or old_data->>'status'='archived' then perform app_private.fail('Use arquivar ou restaurar com confirmação.');end if;
  if p_id is null then
   insert into public.materials(id,name,description,folder_id,file_type,size_bytes,status,access_mode,plan_ids) values(id_out,coalesce((p_data->>'name')::text,''),coalesce((p_data->>'description')::text,''),coalesce((p_data->>'folder_id')::uuid,null),coalesce((p_data->>'file_type')::text,'application/pdf'),coalesce((p_data->>'size_bytes')::bigint,0),coalesce((p_data->>'status')::text,'draft'),coalesce((p_data->>'access_mode')::text,'subscribers'),coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(p_data->'plan_ids') x),'{}'::uuid[]));
  else
   update public.materials set name=case when p_data?'name' then (p_data->>'name')::text else name end,description=case when p_data?'description' then (p_data->>'description')::text else description end,folder_id=case when p_data?'folder_id' then (p_data->>'folder_id')::uuid else folder_id end,file_type=case when p_data?'file_type' then (p_data->>'file_type')::text else file_type end,size_bytes=case when p_data?'size_bytes' then (p_data->>'size_bytes')::bigint else size_bytes end,status=case when p_data?'status' then (p_data->>'status')::text else status end,access_mode=case when p_data?'access_mode' then (p_data->>'access_mode')::text else access_mode end,plan_ids=case when p_data?'plan_ids' then coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(p_data->'plan_ids') x),'{}'::uuid[]) else plan_ids end where id=id_out;
  end if;
  if exists(select 1 from public.materials t,unnest(t.plan_ids) x where t.id=id_out and not exists(select 1 from public.plans where id=x)) then perform app_private.fail('Plano inválido.');end if;
  -- lesson_ids substitui o conjunto inteiro; lesson_id antigo é ignorado.
  if p_data?'lesson_ids' then
   if jsonb_array_length(p_data->'lesson_ids')>200 then perform app_private.fail('Vincule no máximo 200 aulas.');end if;
   ids:=array(select distinct x::uuid from jsonb_array_elements_text(p_data->'lesson_ids') x);
   if exists(select 1 from unnest(ids) x where not exists(select 1 from public.lessons where id=x)) then perform app_private.fail('Aula indisponível.');end if;
   delete from public.material_lessons where material_id=id_out and lesson_id<>all(ids);
   insert into public.material_lessons(material_id,lesson_id) select id_out,x from unnest(ids) x on conflict do nothing;
  end if;
 when 'plans' then
  perform app_private.validate_keys(p_data,array['name','slug','price_cents','access_months','benefits','active','interest_free','listed']);
  if p_data?'interest_free' and jsonb_typeof(p_data->'interest_free')<>'boolean' then perform app_private.fail('Marcação de parcelamento sem juros inválida.');end if;
  if p_data?'listed' and jsonb_typeof(p_data->'listed')<>'boolean' then perform app_private.fail('Marcação de lista de planos inválida.');end if;
  if p_id is not null then select to_jsonb(t) into old_data from public.plans t where id=p_id for update;if old_data is null then perform app_private.fail('Registro indisponível.');end if;end if;
  if p_id is null then
   insert into public.plans(id,name,slug,price_cents,access_months,benefits,active,interest_free,listed) values(id_out,coalesce((p_data->>'name')::text,''),coalesce((p_data->>'slug')::text,''),coalesce((p_data->>'price_cents')::integer,0),coalesce((p_data->>'access_months')::integer,12),coalesce(p_data->'benefits','[]'::jsonb),coalesce((p_data->>'active')::boolean,false),coalesce((p_data->>'interest_free')::boolean,false),coalesce((p_data->>'listed')::boolean,true));
  else
   update public.plans set name=case when p_data?'name' then (p_data->>'name')::text else name end,slug=case when p_data?'slug' then (p_data->>'slug')::text else slug end,price_cents=case when p_data?'price_cents' then (p_data->>'price_cents')::integer else price_cents end,access_months=case when p_data?'access_months' then (p_data->>'access_months')::integer else access_months end,benefits=case when p_data?'benefits' then p_data->'benefits' else benefits end,active=case when p_data?'active' then (p_data->>'active')::boolean else active end,interest_free=case when p_data?'interest_free' then (p_data->>'interest_free')::boolean else interest_free end,listed=case when p_data?'listed' then (p_data->>'listed')::boolean else listed end where id=id_out;
  end if;
 when 'spaces' then
  perform app_private.validate_keys(p_data,array['name','description','status','access_mode','plan_ids','order_index']);
  if p_id is not null then select to_jsonb(t) into old_data from public.spaces t where id=p_id for update;if old_data is null then perform app_private.fail('Registro indisponível.');end if;end if;
  if p_data->>'status'='archived' or old_data->>'status'='archived' then perform app_private.fail('Use arquivar ou restaurar com confirmação.');end if;
  if p_id is null then
   insert into public.spaces(id,name,description,status,access_mode,plan_ids,order_index) values(id_out,coalesce((p_data->>'name')::text,''),coalesce((p_data->>'description')::text,''),coalesce((p_data->>'status')::text,'draft'),coalesce((p_data->>'access_mode')::text,'subscribers'),coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(p_data->'plan_ids') x),'{}'::uuid[]),coalesce((p_data->>'order_index')::integer,0));
  else
   update public.spaces set name=case when p_data?'name' then (p_data->>'name')::text else name end,description=case when p_data?'description' then (p_data->>'description')::text else description end,status=case when p_data?'status' then (p_data->>'status')::text else status end,access_mode=case when p_data?'access_mode' then (p_data->>'access_mode')::text else access_mode end,plan_ids=case when p_data?'plan_ids' then coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(p_data->'plan_ids') x),'{}'::uuid[]) else plan_ids end,order_index=case when p_data?'order_index' then (p_data->>'order_index')::integer else order_index end where id=id_out;
  end if;
  if exists(select 1 from public.spaces t,unnest(t.plan_ids) x where t.id=id_out and not exists(select 1 from public.plans where id=x)) then perform app_private.fail('Plano inválido.');end if;
 when 'legal_versions' then
  perform app_private.validate_keys(p_data,array['kind','version','title','body','published','demo']);
  if p_id is not null then select to_jsonb(t) into old_data from public.legal_versions t where id=p_id for update;if old_data is null then perform app_private.fail('Registro indisponível.');end if;end if;
  if p_id is not null and exists(select 1 from public.legal_acceptances where legal_version_id=p_id) and exists(select 1 from jsonb_each(p_data) x where x.key<>'published' and x.value is distinct from old_data->x.key) then perform app_private.fail('Crie uma nova versão do texto legal.');end if;
  if coalesce((p_data->>'published')::boolean,false) then update public.legal_versions set published=false where kind=coalesce(p_data->>'kind',old_data->>'kind') and id<>id_out;end if;
  if p_id is null then
   insert into public.legal_versions(id,kind,version,title,body,published,demo) values(id_out,coalesce((p_data->>'kind')::text,''),coalesce((p_data->>'version')::text,''),coalesce((p_data->>'title')::text,''),coalesce((p_data->>'body')::text,''),coalesce((p_data->>'published')::boolean,false),coalesce((p_data->>'demo')::boolean,false));
  else
   update public.legal_versions set kind=case when p_data?'kind' then (p_data->>'kind')::text else kind end,version=case when p_data?'version' then (p_data->>'version')::text else version end,title=case when p_data?'title' then (p_data->>'title')::text else title end,body=case when p_data?'body' then (p_data->>'body')::text else body end,published=case when p_data?'published' then (p_data->>'published')::boolean else published end,demo=case when p_data?'demo' then (p_data->>'demo')::boolean else demo end where id=id_out;
  end if;
 when 'onboarding' then
  perform app_private.validate_keys(p_data,array['name_label','company_label','company_required']);
  if p_id is not null then select to_jsonb(t) into old_data from public.onboarding t where id=p_id for update;if old_data is null then perform app_private.fail('Registro indisponível.');end if;end if;
  if p_id is null then
   insert into public.onboarding(id,name_label,company_label,company_required) values(id_out,coalesce((p_data->>'name_label')::text,'Nome completo'),coalesce((p_data->>'company_label')::text,'Empresa'),coalesce((p_data->>'company_required')::boolean,true));
  else
   update public.onboarding set name_label=case when p_data?'name_label' then (p_data->>'name_label')::text else name_label end,company_label=case when p_data?'company_label' then (p_data->>'company_label')::text else company_label end,company_required=case when p_data?'company_required' then (p_data->>'company_required')::boolean else company_required end where id=id_out;
  end if;
 when 'onboarding_questions' then
  perform app_private.validate_keys(p_data,array['key','label','type','options','required','active','order_index']);
  if p_id is not null then select to_jsonb(t) into old_data from public.onboarding_questions t where id=p_id for update;if old_data is null then perform app_private.fail('Registro indisponível.');end if;end if;
  if p_id is null then
   insert into public.onboarding_questions(id,key,label,type,options,required,active,order_index) values(id_out,coalesce((p_data->>'key')::text,''),coalesce((p_data->>'label')::text,''),coalesce((p_data->>'type')::text,'text'),coalesce(p_data->'options','[]'::jsonb),coalesce((p_data->>'required')::boolean,false),coalesce((p_data->>'active')::boolean,true),coalesce((p_data->>'order_index')::integer,0));
  else
   update public.onboarding_questions set key=case when p_data?'key' then (p_data->>'key')::text else key end,label=case when p_data?'label' then (p_data->>'label')::text else label end,type=case when p_data?'type' then (p_data->>'type')::text else type end,options=case when p_data?'options' then p_data->'options' else options end,required=case when p_data?'required' then (p_data->>'required')::boolean else required end,active=case when p_data?'active' then (p_data->>'active')::boolean else active end,order_index=case when p_data?'order_index' then (p_data->>'order_index')::integer else order_index end where id=id_out;
  end if;
 else perform app_private.fail('Esta entidade não permite edição.');end case;
 if p_entity='courses' and exists(select 1 from public.courses c where c.id=id_out and c.status='published' and c.certificate_enabled and (cardinality(c.required_lesson_ids)=0 or not exists(select 1 from public.lessons l where l.id=any(c.required_lesson_ids) and not l.is_preview) or coalesce((select sum(l.duration_seconds) from public.lessons l where l.id=any(c.required_lesson_ids)),0)<=0)) then perform app_private.fail('Configure aulas obrigatórias e carga horária antes de publicar o certificado.');end if;
 perform app_private.audit(u,case when p_id is null then 'create' else 'update' end,p_entity,id_out);
 return jsonb_build_object('id',id_out);
end $$;
revoke execute on function public.app_admin_save(text,uuid,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.app_admin_save(text,uuid,jsonb) to authenticated;

-- Planos que o aluno compra para liberar um curso ou módulo bloqueado por Planos selecionados: ativos, com preço,
-- do mais barato ao mais caro. Equipe, quem já tem acesso e as outras regras recebem a lista vazia.
create function app_private.unlock_plans(p_actor uuid,p_locked boolean,p_mode text,p_plan_ids uuid[]) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'slug',p.slug,'name',p.name,'price_cents',p.price_cents,'access_months',p.access_months,'interest_free',p.interest_free) order by p.price_cents,p.name,p.id),'[]'::jsonb)
 from public.plans p
 where p_locked and p_mode='plans' and p.id=any(p_plan_ids) and p.active and p.price_cents>0
  and exists(select 1 from public.profiles where id=p_actor and role='member' and not suspended)
$$;
revoke execute on function app_private.unlock_plans(uuid,boolean,text,uuid[]) from public,anon,authenticated,service_role;

-- Recriada a partir de 202611260015_default_sections.sql. O curso e cada módulo trazem unlock_plans. O módulo com regra
-- própria passa a valer para admin e instrutor como em lesson_access; antes ele vinha bloqueado com as aulas abertas.
create or replace function public.app_course(p_slug text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=app_private.actor();c public.courses;staff boolean:=app_private.is_staff(u,array['admin','instructor']);begin
 select * into c from public.courses where slug=p_slug and (status='published' or staff);
 if not found then perform app_private.fail('Curso indisponível.');end if;
 return jsonb_build_object('course',app_private.course_json(u,c.id)||jsonb_build_object('unlock_plans',app_private.unlock_plans(u,not app_private.course_access(u,c.id),c.access_mode,c.plan_ids)),'modules',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'slug',m.slug,'title',m.title,'order_index',m.order_index,'can_access',app_private.course_access(u,c.id) and (m.access_mode='inherit' or staff or app_private.entitled(u,m.access_mode,m.plan_ids)),'unlock_plans',app_private.unlock_plans(u,app_private.course_access(u,c.id) and not app_private.entitled(u,m.access_mode,m.plan_ids),m.access_mode,m.plan_ids),'sections',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'title',s.title,'order_index',s.order_index,'is_bonus',s.is_bonus,'is_default',s.is_default,'lessons',coalesce((select jsonb_agg(app_private.lesson_summary(u,l.id) order by l.order_index,l.id) from public.lessons l where l.section_id=s.id and (l.status='published' or staff)),'[]'::jsonb)) order by s.order_index,s.id) from public.sections s where s.module_id=m.id and (s.status='published' or staff)),'[]'::jsonb)) order by m.order_index,m.id) from public.modules m where m.course_id=c.id and (m.status='published' or staff)),'[]'::jsonb));
end $$;
revoke execute on function public.app_course(text) from public,anon;grant execute on function public.app_course(text) to authenticated;

notify pgrst, 'reload schema';
commit;
