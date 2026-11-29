begin;

-- Interruptor do portal público e topo do catálogo na marca da instalação. Desligado (o padrão) é o comportamento de hoje.
-- A cor da marca é o fundo da imagem de compartilhamento, sempre com texto branco por cima.
alter table app_private.installation_brand
  add column brand_color text not null default '#000000' check (brand_color ~ '^#[0-9a-f]{6}$'),
  add column portal_enabled boolean not null default false,
  add column portal_title text not null default 'Cursos' check (char_length(portal_title) between 1 and 80),
  add column portal_subtitle text not null default '' check (char_length(portal_subtitle) <= 200);

-- Esconder do portal público tira o curso das páginas abertas; para os membros nada muda.
alter table public.courses add column portal_hidden boolean not null default false;

-- Contraste WCAG do branco sobre a cor. Só recebe cor já no formato #rrggbb; a mesma fórmula está em whiteContrast (src/brand.tsx).
create function app_private.white_contrast(p_color text) returns numeric language sql immutable set search_path='' as $$
 select 1.05/(sum(k.w*case when c.v<=0.04045 then c.v/12.92 else power((c.v+0.055)/1.055,2.4) end)+0.05)
 from (values(0,0.2126),(1,0.7152),(2,0.0722)) k(i,w)
 cross join lateral (select get_byte(decode(substr(p_color,2,6),'hex'),k.i)/255.0 v) c
$$;
create function app_private.portal_open() returns boolean language sql stable security definer set search_path='' as $$
 select portal_enabled from app_private.installation_brand where singleton
$$;
revoke execute on function app_private.white_contrast(text), app_private.portal_open() from public, anon, authenticated, service_role;

create function public.app_admin_save_brand_color(p_color text) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=app_private.require_role(array['admin']);new_color text:=lower(btrim(p_color));
begin
 if new_color is null or new_color !~ '^#[0-9a-f]{6}$' then perform app_private.fail('Use uma cor no formato #RRGGBB.');end if;
 if app_private.white_contrast(new_color)<4.5 then perform app_private.fail('Escolha uma cor mais escura. O texto branco precisa de contraste de pelo menos 4,5:1.');end if;
 update app_private.installation_brand set brand_color=new_color where singleton and brand_color<>new_color;
 if found then perform app_private.audit(actor_id,'save','installation_brand',null);end if;
 return jsonb_build_object('brand_color',new_color);
end $$;
revoke execute on function public.app_admin_save_brand_color(text) from public, anon, authenticated, service_role;
grant execute on function public.app_admin_save_brand_color(text) to authenticated;

-- Nulo mantém o valor. Os textos são aparados como em app_admin_save_installation_name.
create function public.app_admin_save_portal(p_enabled boolean default null,p_title text default null,p_subtitle text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor_id uuid:=app_private.require_role(array['admin']);
 new_title text:=btrim(p_title,U&'\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\202F\205F\3000');
 new_subtitle text:=btrim(p_subtitle,U&'\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\202F\205F\3000');
 current_brand app_private.installation_brand;
begin
 if p_title is not null and char_length(new_title) not between 1 and 80 then perform app_private.fail('Informe o título do topo, com até 80 caracteres.');end if;
 if char_length(new_subtitle)>200 then perform app_private.fail('A frase do topo tem até 200 caracteres.');end if;
 select * into strict current_brand from app_private.installation_brand where singleton for update;
 if p_enabled<>current_brand.portal_enabled then perform app_private.audit(actor_id,case when p_enabled then 'enable' else 'disable' end,'portal',null);end if;
 if new_title<>current_brand.portal_title or new_subtitle<>current_brand.portal_subtitle then perform app_private.audit(actor_id,'save','portal',null);end if;
 update app_private.installation_brand set portal_enabled=coalesce(p_enabled,portal_enabled),portal_title=coalesce(new_title,portal_title),
  portal_subtitle=coalesce(new_subtitle,portal_subtitle) where singleton returning * into current_brand;
 return jsonb_build_object('enabled',current_brand.portal_enabled,'title',current_brand.portal_title,'subtitle',current_brand.portal_subtitle);
end $$;
revoke execute on function public.app_admin_save_portal(boolean,text,text) from public, anon, authenticated, service_role;
grant execute on function public.app_admin_save_portal(boolean,text,text) to authenticated;

-- Recriada a partir de 202611290006_plan_listed.sql. Acrescenta brand_color e portal_enabled; o topo do catálogo
-- chega ao visitante pelas RPCs do portal, só com ele ligado.
create or replace function public.app_public_context(p_plan text default null) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('modules',app_private.modules_json(),'name',(select name from app_private.installation_brand where singleton),'logo_light',(select logo_light from app_private.installation_brand where singleton),'logo_dark',(select logo_dark from app_private.installation_brand where singleton),'icon',(select icon from app_private.installation_brand where singleton),'logo_light_ratio',(select logo_light_ratio from app_private.installation_brand where singleton),'logo_dark_ratio',(select logo_dark_ratio from app_private.installation_brand where singleton),'brand_color',(select brand_color from app_private.installation_brand where singleton),'portal_enabled',app_private.portal_open(),'legal_ready',(select count(distinct kind)=2 from public.legal_versions where published and not demo),'registration_enabled',(select count(distinct kind)=2 from public.legal_versions where published and not demo),
 'legal_versions',coalesce((select jsonb_agg(jsonb_build_object('id',id,'kind',kind,'version',version,'title',title,'body',body,'demo',demo)) from public.legal_versions where published),'[]'::jsonb),'plans',coalesce((select jsonb_agg(to_jsonb(p)-'created_at') from public.plans p where active and (listed or id::text=p_plan or slug=p_plan)),'[]'::jsonb),'onboarding_questions',coalesce((select jsonb_agg(to_jsonb(q) order by order_index,id) from public.onboarding_questions q where active),'[]'::jsonb))
$$;
revoke execute on function public.app_public_context(text) from public, anon, authenticated, service_role;
grant execute on function public.app_public_context(text) to anon, authenticated;
comment on function public.app_public_context(text) is 'anon-ok: configuração pública, marca e versões legais, sem segredos';

-- Recriada a partir de 202611290006_plan_listed.sql. settings acrescenta brand_color, portal_enabled, portal_title e portal_subtitle.
create or replace function public.app_bootstrap() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=app_private.actor(true);oid uuid;begin
 for oid in select o.id from public.orders o join auth.users a on a.id=u and a.email_confirmed_at is not null and lower(a.email)=lower(o.buyer_data->>'email') where o.status='paid' and o.finalized_at is null and (o.user_id is null or o.user_id=u) loop perform app_private.finalize_order(oid,u);end loop;
 return jsonb_build_object('profile',app_private.profile_json(u),'plans',coalesce((select jsonb_agg(to_jsonb(p)-'created_at') from public.plans p where active and (listed or app_private.is_staff(u,array['admin','instructor','moderator']))),'[]'::jsonb),'settings',jsonb_build_object('modules',app_private.modules_json(),'name',(select name from app_private.installation_brand where singleton),'name_revision',(select revision from app_private.installation_brand where singleton),'logo_light',(select logo_light from app_private.installation_brand where singleton),'logo_dark',(select logo_dark from app_private.installation_brand where singleton),'icon',(select icon from app_private.installation_brand where singleton),'logo_light_ratio',(select logo_light_ratio from app_private.installation_brand where singleton),'logo_dark_ratio',(select logo_dark_ratio from app_private.installation_brand where singleton),'brand_color',(select brand_color from app_private.installation_brand where singleton),'portal_enabled',app_private.portal_open(),'portal_title',(select portal_title from app_private.installation_brand where singleton),'portal_subtitle',(select portal_subtitle from app_private.installation_brand where singleton),'terms_url','/termos','privacy_url','/privacidade','onboarding',(select to_jsonb(o)-'singleton' from public.onboarding o limit 1),'onboarding_questions',coalesce((select jsonb_agg(to_jsonb(q) order by order_index,id) from public.onboarding_questions q where active),'[]'::jsonb),'capabilities',jsonb_build_object('checkout',false,'bunny',false)),
 'orders',coalesce((select jsonb_agg(jsonb_build_object('id',id,'plan_id',plan_id,'status',status,'amount_cents',amount_cents,'created_at',created_at,'checkout_url',checkout_url) order by created_at desc) from public.orders where user_id=u),'[]'::jsonb));
end $$;
revoke execute on function public.app_bootstrap() from public, anon, authenticated, service_role;
grant execute on function public.app_bootstrap() to authenticated;

-- Recriada a partir de 202611290006_plan_listed.sql. Muda só o ramo de cursos, que grava portal_hidden.
create or replace function public.app_admin_save(p_entity text,p_id uuid,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=app_private.require_role(app_private.entity_roles(p_entity));id_out uuid:=coalesce(p_id,gen_random_uuid());old_data jsonb;ids uuid[];cid uuid;begin
 case p_entity
 when 'courses' then
  perform app_private.validate_keys(p_data,array['slug','title','description','cover_url','status','access_mode','plan_ids','certificate_enabled','signer_name','signer_title','signature_url','portal_hidden']);
  if p_id is not null then select to_jsonb(t) into old_data from public.courses t where id=p_id for update;if old_data is null then perform app_private.fail('Registro indisponível.');end if;end if;
  if p_data->>'status'='archived' or old_data->>'status'='archived' then perform app_private.fail('Use arquivar ou restaurar com confirmação.');end if;
  if p_id is null then
   insert into public.courses(id,slug,title,description,cover_url,status,access_mode,plan_ids,certificate_enabled,signer_name,signer_title,signature_url,portal_hidden) values(id_out,coalesce((p_data->>'slug')::text,''),coalesce((p_data->>'title')::text,''),coalesce((p_data->>'description')::text,''),coalesce((p_data->>'cover_url')::text,null),coalesce((p_data->>'status')::text,'draft'),coalesce((p_data->>'access_mode')::text,'subscribers'),coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(p_data->'plan_ids') x),'{}'::uuid[]),coalesce((p_data->>'certificate_enabled')::boolean,false),coalesce((p_data->>'signer_name')::text,''),coalesce((p_data->>'signer_title')::text,''),coalesce((p_data->>'signature_url')::text,null),coalesce((p_data->>'portal_hidden')::boolean,false));
  else
   update public.courses set slug=case when p_data?'slug' then (p_data->>'slug')::text else slug end,title=case when p_data?'title' then (p_data->>'title')::text else title end,description=case when p_data?'description' then (p_data->>'description')::text else description end,cover_url=case when p_data?'cover_url' then (p_data->>'cover_url')::text else cover_url end,status=case when p_data?'status' then (p_data->>'status')::text else status end,access_mode=case when p_data?'access_mode' then (p_data->>'access_mode')::text else access_mode end,plan_ids=case when p_data?'plan_ids' then coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(p_data->'plan_ids') x),'{}'::uuid[]) else plan_ids end,certificate_enabled=case when p_data?'certificate_enabled' then (p_data->>'certificate_enabled')::boolean else certificate_enabled end,signer_name=case when p_data?'signer_name' then (p_data->>'signer_name')::text else signer_name end,signer_title=case when p_data?'signer_title' then (p_data->>'signer_title')::text else signer_title end,signature_url=case when p_data?'signature_url' then (p_data->>'signature_url')::text else signature_url end,portal_hidden=case when p_data?'portal_hidden' then (p_data->>'portal_hidden')::boolean else portal_hidden end where id=id_out;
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

-- Recriada a partir de 202611290004_rating_admin.sql. Acrescenta o rótulo do alvo portal.
create or replace function public.app_admin_audit(p_query text default '',p_page integer default 1)
returns jsonb language plpgsql security definer set search_path='' as $$
declare admin_id uuid:=app_private.require_role(array['admin']); term text:=btrim(p_query); result jsonb;
begin
 if p_page is null or p_page not between 1 and 100000 or p_query is null or length(p_query)>200 then
  perform app_private.fail('Busca inválida.');
 end if;
 with source_events as (
  (select id,created_at,actor_id,target_id,target_type,reason,action
   from public.audit_events where term=''
   order by created_at desc,id limit 20 offset (p_page-1)*20)
  union all
  select id,created_at,actor_id,target_id,target_type,reason,action
  from public.audit_events where term<>''
 ), described as (
  select e.id,e.created_at,e.actor_id,a.full_name actor_name,e.target_id,e.target_type,e.reason,
   case e.action
    when 'export:csv' then 'Exportação CSV'
    when 'create' then 'Criação' when 'update' then 'Edição' when 'archive' then 'Arquivamento'
    when 'restore' then 'Restauração' when 'save' then 'Salvamento' when 'remove' then 'Remoção'
    when 'delete' then 'Exclusão definitiva' when 'unlink' then 'Material desvinculado da aula'
    when 'enable' then 'Ativação' when 'disable' then 'Desativação' when 'resubmit' then 'Reenvio para revisão'
    when 'member-change' then 'Alteração de acesso' when 'password-setup-complete' then 'Definição de senha'
    when 'moderate:approve' then 'Aprovação' when 'moderate:approved' then 'Aprovação'
    when 'moderate:reject' then 'Rejeição' when 'moderate:rejected' then 'Rejeição'
    when 'moderate:hide' then 'Ocultação' when 'moderate:remove' then 'Remoção pela moderação'
    when 'moderate:resolved' then 'Denúncia tratada' when 'moderate:dismissed' then 'Denúncia improcedente'
    when 'reply:open' then 'Resposta a chamado aberto' when 'reply:in_progress' then 'Resposta em atendimento'
    when 'reply:waiting_member' then 'Resposta aguardando o membro' when 'reply:resolved' then 'Chamado resolvido'
    when 'reply:closed' then 'Chamado encerrado' when 'reply:pending' then 'Resposta a chamado pendente'
    when 'privacy:processing' then 'Solicitação em análise' when 'privacy:completed' then 'Solicitação concluída'
    when 'privacy:rejected' then 'Solicitação recusada' when 'feedback.status' then 'Alteração da situação do feedback'
    when 'catalog_launch_create' then 'Criação de lançamento'
    when 'payment:paid' then 'Pagamento confirmado' when 'payment:refunded' then 'Pagamento estornado'
    when 'payment:chargeback' then 'Pagamento contestado' when 'payment:expired' then 'Pagamento expirado'
    when 'payment:cancelled' then 'Pagamento cancelado'
    when 'feature' then 'Marcação de depoimento' when 'unfeature' then 'Remoção de depoimento'
    else case split_part(e.action,':',1)
     when 'payment' then 'Evento de pagamento' when 'invite' then 'Evento de convite' when 'reply' then 'Resposta a chamado'
     else case when e.action like 'catalog_launch_%' then 'Alteração de lançamento' else 'Ação registrada' end
    end
   end action_label,
   case e.target_type
    when 'member_csv' then 'Membros' when 'order_csv' then 'Pedidos'
    when 'profiles' then 'Membro' when 'plans' then 'Plano' when 'orders' then 'Pedido'
    when 'courses' then 'Curso' when 'modules' then 'Módulo' when 'sections' then 'Seção' when 'lessons' then 'Aula'
    when 'course_signature' then 'Assinatura do curso' when 'lesson_presentation' then 'Apresentação da aula'
    when 'material_folders' then 'Pasta de materiais' when 'materials' then 'Material'
    when 'spaces' then 'Espaço da comunidade' when 'post' then 'Publicação' when 'posts' then 'Publicação'
    when 'reply' then 'Resposta' when 'report' then 'Denúncia' when 'tickets' then 'Chamado'
    when 'lesson_comment' then 'Comentário de aula' when 'live_events' then 'Encontro'
    when 'podcast_episodes' then 'Episódio' when 'feedback' then 'Feedback' when 'privacy_request' then 'Solicitação de privacidade'
    when 'legal_versions' then 'Documento legal' when 'onboarding' then 'Onboarding'
    when 'onboarding_questions' then 'Pergunta do onboarding' when 'installation_brand' then 'Marca da instalação' when 'portal' then 'Portal público'
    when 'catalog_launch' then 'Lançamento' when 'ratings' then 'Avaliação'
    when 'module_community' then 'Módulo Comunidade' when 'module_materials' then 'Módulo Materiais'
    when 'module_podcasts' then 'Módulo Podcasts' when 'module_ranking' then 'Módulo Ranking'
    when 'module_live_events' then 'Módulo Encontros' when 'module_support' then 'Módulo Suporte'
    when 'module_help' then 'Módulo Central de ajuda' when 'module_feedback' then 'Módulo Feedback'
    else 'Registro administrativo'
   end target_label,
   coalesce(nullif(member.full_name,''),plan.name,course.title,module.title,section.title,lesson.title,
    folder.name,material.name,space.name,post.title,reply_post.title,ticket.subject,meeting.title,episode.title,
    legal.title,question.label,left(comment.body,100),left(feedback.body,100),launch.title,left(nullif(rating.comment,''),100)) target_name,
   coalesce(case when member.id is not null then '/admin/membros/'||member.id end,
    case when course.id is not null then '/admin/cursos/'||course.id end,
    case when module.id is not null then '/admin/cursos/'||module.course_id||'?aba=estrutura' end,
    case when post.id is not null then '/admin/comunidade/'||post.id end,
    case when reply_post.id is not null then '/admin/comunidade/'||reply_post.id end,
    case when ticket.id is not null then '/admin/suporte/'||ticket.id end,
    case when meeting.id is not null then '/admin/encontros' end,
    case when episode.id is not null then '/admin/podcasts/'||episode.id end,
    case when e.target_type='orders' then '/admin/pedidos/'||e.target_id end,
    case when rating.id is not null then '/admin/avaliacoes' end
   ) target_path
  from source_events e
  left join public.profiles a on a.id=e.actor_id
  left join public.profiles member on e.target_type='profiles' and member.id=e.target_id
  left join public.plans plan on e.target_type='plans' and plan.id=e.target_id
  left join public.courses course on e.target_type in ('courses','course_signature') and course.id=e.target_id
  left join public.modules module on e.target_type='modules' and module.id=e.target_id
  left join public.sections section on e.target_type='sections' and section.id=e.target_id
  left join public.lessons lesson on e.target_type in ('lessons','lesson_presentation') and lesson.id=e.target_id
  left join public.material_folders folder on e.target_type='material_folders' and folder.id=e.target_id
  left join public.materials material on e.target_type='materials' and material.id=e.target_id
  left join public.spaces space on e.target_type='spaces' and space.id=e.target_id
  left join public.posts post on e.target_type in ('post','posts') and post.id=e.target_id
  left join public.reports report on e.target_type='report' and report.id=e.target_id
  left join public.replies reply on reply.id=case e.target_type when 'reply' then e.target_id when 'report' then report.reply_id end
  left join public.posts reply_post on reply_post.id=coalesce(reply.post_id,report.post_id)
  left join public.tickets ticket on e.target_type='tickets' and ticket.id=e.target_id
  left join public.live_events meeting on e.target_type='live_events' and meeting.id=e.target_id
  left join public.podcast_episodes episode on e.target_type='podcast_episodes' and episode.id=e.target_id
  left join public.legal_versions legal on e.target_type='legal_versions' and legal.id=e.target_id
  left join public.onboarding_questions question on e.target_type='onboarding_questions' and question.id=e.target_id
  left join public.lesson_comments comment on e.target_type='lesson_comment' and comment.id=e.target_id
  left join public.feedbacks feedback on e.target_type='feedback' and feedback.id=e.target_id
  left join app_private.catalog_launches launch on launch.id=e.target_id and e.action like 'catalog_launch_%'
  left join public.ratings rating on e.target_type='ratings' and rating.id=e.target_id
 ), filtered as (
  select * from described where term='' or strpos(lower(concat_ws(' ',actor_name,action_label,target_name,target_label,reason,target_id,actor_id)),lower(term))>0
 ), rows as (
  select * from filtered order by created_at desc,id limit 20 offset (case when term='' then 0 else (p_page-1)*20 end)
 )
 select jsonb_build_object('items',coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc,r.id) from rows r),'[]'::jsonb),
  'total',case when term='' then (select count(*) from public.audit_events) else (select count(*) from filtered) end,'page',p_page,'page_size',20) into result;
 return result;
end $$;
revoke execute on function public.app_admin_audit(text,integer) from public, anon, authenticated, service_role;
grant execute on function public.app_admin_audit(text,integer) to authenticated;

notify pgrst, 'reload schema';
commit;
