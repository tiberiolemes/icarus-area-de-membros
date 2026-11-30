begin;

-- Personalização da tela de acesso: layout, inverter, textos, cor do texto, fundo pronto ou imagem e logo exclusiva.
-- Os fundos prontos são desenhados no navegador a partir da cor da marca; só a imagem e a logo ficam no bucket icarus-brand.
alter table app_private.installation_brand
  add column access_layout text not null default 'split' check (access_layout in ('classic', 'modern', 'split', 'full', 'floating')),
  add column access_flipped boolean not null default false,
  add column access_title text not null default '' check (char_length(access_title) <= 100),
  add column access_description text not null default '' check (char_length(access_description) <= 300),
  add column access_text_color text not null default 'white' check (access_text_color in ('black', 'white')),
  add column access_background text not null default 'default'
    check (access_background in ('default', 'rings', 'grid', 'lines', 'dots', 'checker', 'mosaic', 'gradient', 'image')),
  add column access_background_path text check (access_background_path ~ '^access/background-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$'),
  add column access_logo_path text check (access_logo_path ~ '^access/logo-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|webp|svg)$'),
  add column access_logo_ratio double precision check (access_logo_ratio between (1.0 / 4096) and 4096),
  add constraint installation_brand_access_image_check check ((access_background = 'image') = (access_background_path is not null)),
  add constraint installation_brand_access_logo_check check ((access_logo_path is null) = (access_logo_ratio is null));

-- A instalação existente mantém o visual de hoje (Clássico) até o admin salvar; a nova nasce na Tela dividida.
-- A escolha fica numa função para supabase/tests/access_screen.sql provar os dois casos; só o dono a executa.
create function app_private.access_screen_initial_layout() returns text language sql stable set search_path = '' as $$
  select case when exists (select 1 from public.profiles) then 'classic' else 'split' end
$$;
revoke execute on function app_private.access_screen_initial_layout() from public, anon, authenticated, service_role;
update app_private.installation_brand set access_layout = app_private.access_screen_initial_layout() where singleton;

-- O fundo otimizado chega em JPEG no Safari. Preserve o contrato do bucket e interrompa a atualização se ele tiver sido reconfigurado.
update storage.buckets set allowed_mime_types = array['image/png', 'image/webp', 'image/svg+xml', 'image/jpeg']
where id = 'icarus-brand' and public and file_size_limit = 512000 and allowed_mime_types = array['image/png', 'image/webp', 'image/svg+xml'];
do $$
begin
  if not exists(select 1 from storage.buckets where id = 'icarus-brand' and public and file_size_limit = 512000 and allowed_mime_types = array['image/png', 'image/webp', 'image/svg+xml', 'image/jpeg']) then
    raise exception 'O bucket icarus-brand está com outra configuração. Confira o bucket antes de habilitar JPEG.';
  end if;
end $$;

-- Recriada a partir de 202611260013_installation_brand_svg.sql. Acrescenta a logo e a imagem de fundo da tela de acesso.
create or replace function public.app_brand_asset_begin(p_actor_id uuid, p_variant text, p_content_type text)
returns text language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.service_actor(p_actor_id);
  if not app_private.is_staff(p_actor_id, array['admin']) then perform app_private.fail(); end if;
  perform app_private.throttle(p_actor_id, 'brand-asset', 10);
  if p_variant in ('light', 'dark') and p_content_type in ('image/png', 'image/webp', 'image/svg+xml') then
    return 'logo/' || p_variant || '-' || gen_random_uuid() || case p_content_type when 'image/png' then '.png' when 'image/webp' then '.webp' else '.svg' end;
  elsif (p_variant = 'access_logo' and p_content_type in ('image/png', 'image/webp', 'image/svg+xml'))
    or (p_variant = 'access_background' and p_content_type in ('image/png', 'image/jpeg', 'image/webp')) then
    return 'access/' || case p_variant when 'access_logo' then 'logo-' else 'background-' end || gen_random_uuid()
      || case p_content_type when 'image/png' then '.png' when 'image/jpeg' then '.jpg' when 'image/webp' then '.webp' else '.svg' end;
  elsif (p_variant = 'icon' and p_content_type in ('image/png', 'image/svg+xml')) or (p_variant = 'signature' and p_content_type = 'image/png') then
    return p_variant || '/' || gen_random_uuid() || case p_content_type when 'image/svg+xml' then '.svg' else '.png' end;
  end if;
  perform app_private.fail('Formato de imagem não permitido.');
end $$;
revoke execute on function public.app_brand_asset_begin(uuid, text, text) from public, anon, authenticated;
grant execute on function public.app_brand_asset_begin(uuid, text, text) to service_role;

create function app_private.access_screen_json() returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('layout', access_layout, 'flipped', access_flipped, 'title', access_title, 'description', access_description,
    'text_color', access_text_color, 'background', access_background, 'background_path', access_background_path,
    'logo_path', access_logo_path, 'logo_ratio', access_logo_ratio)
  from app_private.installation_brand where singleton
$$;
revoke execute on function app_private.access_screen_json() from public, anon, authenticated, service_role;

-- Só a Edge upload chama, depois de enviar os arquivos novos; ela apaga os de previous na gravação e os novos na recusa.
-- A personalização vem inteira (as oito chaves) e é salva inteira ou recusada sem mudar nada.
create function public.app_access_screen_commit(p_actor_id uuid, p_screen jsonb, p_logo_ratio double precision default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  -- Os espaços de app_admin_save_portal mais tabulação e quebras de linha, só nas pontas; as quebras do meio ficam.
  blank constant text := U&'\0009\000A\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\202F\205F\3000';
  new_title text;
  new_description text;
  new_background_path text;
  new_logo_path text;
  new_logo_ratio double precision;
  current_brand app_private.installation_brand;
begin
  perform app_private.service_actor(p_actor_id);
  if not app_private.is_staff(p_actor_id, array['admin']) then perform app_private.fail(); end if;
  perform app_private.validate_keys(p_screen, array['layout', 'flipped', 'title', 'description', 'text_color', 'background', 'background_path', 'logo_path']);
  if not p_screen ?& array['layout', 'flipped', 'title', 'description', 'text_color', 'background', 'background_path', 'logo_path']
    or jsonb_typeof(p_screen->'flipped') <> 'boolean' or jsonb_typeof(p_screen->'title') <> 'string' or jsonb_typeof(p_screen->'description') <> 'string'
    or jsonb_typeof(p_screen->'background_path') not in ('string', 'null') or jsonb_typeof(p_screen->'logo_path') not in ('string', 'null') then
    perform app_private.fail('Personalização da tela de acesso inválida.');
  end if;
  new_title := btrim(p_screen->>'title', blank);
  new_description := btrim(p_screen->>'description', blank);
  if (p_screen->>'layout') in ('classic', 'modern', 'split', 'full', 'floating') is not true then
    perform app_private.fail('Escolha um dos layouts da tela de acesso.');
  end if;
  if (p_screen->>'text_color') in ('black', 'white') is not true then
    perform app_private.fail('Escolha preto ou branco para o título e a descrição.');
  end if;
  if (p_screen->>'background') in ('default', 'rings', 'grid', 'lines', 'dots', 'checker', 'mosaic', 'gradient', 'image') is not true then
    perform app_private.fail('Escolha um dos planos de fundo.');
  end if;
  if char_length(new_title) > 100 then perform app_private.fail('O título de destaque tem até 100 caracteres.'); end if;
  if char_length(new_description) > 300 then perform app_private.fail('A descrição tem até 300 caracteres.'); end if;
  new_background_path := case when p_screen->>'background' = 'image' then p_screen->>'background_path' end;
  if p_screen->>'background' = 'image' and new_background_path is null then perform app_private.fail('Envie a imagem do plano de fundo.'); end if;
  new_logo_path := p_screen->>'logo_path';

  select * into strict current_brand from app_private.installation_brand where singleton for update;
  -- Caminho novo precisa do arquivo no bucket: o painel aberto há tempo pode mandar um que outra sessão já trocou e apagou.
  if (new_background_path is not null and new_background_path is distinct from current_brand.access_background_path and (
      new_background_path !~ '^access/background-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$'
      or not exists(select 1 from storage.objects where bucket_id = 'icarus-brand' and name = new_background_path)))
    or (new_logo_path is not null and new_logo_path is distinct from current_brand.access_logo_path and (
      new_logo_path !~ '^access/logo-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|webp|svg)$'
      or not exists(select 1 from storage.objects where bucket_id = 'icarus-brand' and name = new_logo_path
        and (new_logo_path !~ '\.svg$' or metadata->>'mimetype' = 'image/svg+xml')))) then
    perform app_private.fail('Imagem indisponível. Envie o arquivo novamente.');
  end if;
  if new_logo_path is null then
    new_logo_ratio := null;
  elsif new_logo_path = current_brand.access_logo_path then
    new_logo_ratio := current_brand.access_logo_ratio;
  elsif p_logo_ratio between (1.0 / 4096) and 4096 then
    new_logo_ratio := p_logo_ratio;
  else
    perform app_private.fail('Proporção da imagem inválida.');
  end if;

  if (p_screen->>'layout', (p_screen->'flipped')::boolean, new_title, new_description, p_screen->>'text_color', p_screen->>'background',
    new_background_path, new_logo_path, new_logo_ratio) is distinct from (current_brand.access_layout, current_brand.access_flipped,
    current_brand.access_title, current_brand.access_description, current_brand.access_text_color, current_brand.access_background,
    current_brand.access_background_path, current_brand.access_logo_path, current_brand.access_logo_ratio) then
    update app_private.installation_brand set access_layout = p_screen->>'layout', access_flipped = (p_screen->'flipped')::boolean,
      access_title = new_title, access_description = new_description, access_text_color = p_screen->>'text_color',
      access_background = p_screen->>'background', access_background_path = new_background_path,
      access_logo_path = new_logo_path, access_logo_ratio = new_logo_ratio
    where singleton;
    perform app_private.audit(p_actor_id, 'save', 'access_screen', null);
  end if;
  return jsonb_build_object('access_screen', app_private.access_screen_json(), 'previous', to_jsonb(array_remove(array[
    case when current_brand.access_background_path is distinct from new_background_path then current_brand.access_background_path end,
    case when current_brand.access_logo_path is distinct from new_logo_path then current_brand.access_logo_path end], null)));
end $$;
revoke execute on function public.app_access_screen_commit(uuid, jsonb, double precision) from public, anon, authenticated, service_role;
grant execute on function public.app_access_screen_commit(uuid, jsonb, double precision) to service_role;

-- Recriada a partir de 202611290007_portal_settings.sql. Acrescenta access_screen, só o necessário para desenhar a tela de acesso.
create or replace function public.app_public_context(p_plan text default null) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('modules',app_private.modules_json(),'name',(select name from app_private.installation_brand where singleton),'logo_light',(select logo_light from app_private.installation_brand where singleton),'logo_dark',(select logo_dark from app_private.installation_brand where singleton),'icon',(select icon from app_private.installation_brand where singleton),'logo_light_ratio',(select logo_light_ratio from app_private.installation_brand where singleton),'logo_dark_ratio',(select logo_dark_ratio from app_private.installation_brand where singleton),'brand_color',(select brand_color from app_private.installation_brand where singleton),'portal_enabled',app_private.portal_open(),'access_screen',app_private.access_screen_json(),'legal_ready',(select count(distinct kind)=2 from public.legal_versions where published and not demo),'registration_enabled',(select count(distinct kind)=2 from public.legal_versions where published and not demo),
 'legal_versions',coalesce((select jsonb_agg(jsonb_build_object('id',id,'kind',kind,'version',version,'title',title,'body',body,'demo',demo)) from public.legal_versions where published),'[]'::jsonb),'plans',coalesce((select jsonb_agg(to_jsonb(p)-'created_at') from public.plans p where active and (listed or id::text=p_plan or slug=p_plan)),'[]'::jsonb),'onboarding_questions',coalesce((select jsonb_agg(to_jsonb(q) order by order_index,id) from public.onboarding_questions q where active),'[]'::jsonb))
$$;
revoke execute on function public.app_public_context(text) from public, anon, authenticated, service_role;
grant execute on function public.app_public_context(text) to anon, authenticated;
comment on function public.app_public_context(text) is 'anon-ok: configuração pública, marca e versões legais, sem segredos';

-- Recriada a partir de 202611290007_portal_settings.sql. Acrescenta o rótulo do alvo access_screen.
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
    when 'access_screen' then 'Tela de acesso'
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
