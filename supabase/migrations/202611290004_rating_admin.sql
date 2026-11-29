begin;

-- Painel de avaliações para admin e instrutor. Só avaliações de alunos não suspensos, com demo igual ao de quem vê,
-- como o ranking, a média pública e os depoimentos.
-- Período, ordem e data seguem updated_at, a data da nota e do comentário mostrados (o convite da conclusão atualiza a nota dos 30%).
-- O período usa dias civis de Brasília, com o primeiro e o último dia incluídos.
create function public.app_admin_ratings(p_target text default null,p_course_id uuid default null,
 p_from date default null,p_through date default null,p_page integer default 1)
returns jsonb language plpgsql security definer set search_path='' as $$
declare viewer uuid:=app_private.require_role(array['admin','instructor']);viewer_demo boolean;result jsonb;
begin
 if (p_target is not null and p_target not in ('lesson','course','event')) or p_page is null or p_page not between 1 and 100000 then
  perform app_private.fail('Filtros inválidos.');
 end if;
 if p_from>p_through then perform app_private.fail('Período inválido.');end if;
 select demo into viewer_demo from public.profiles where id=viewer;
 with filtered as (
  select r.id,r.stars,r.comment,r.featured,r.created_at,r.updated_at,m.full_name member_name,
   case when r.lesson_id is not null then 'lesson' when r.course_id is not null then 'course' else 'event' end target,
   coalesce(l.title,c.title,e.title) target_title,c.title course_title
  from public.ratings r
  join public.profiles m on m.id=r.user_id and m.role='member' and not m.suspended and m.demo=viewer_demo
  left join public.lessons l on l.id=r.lesson_id
  left join public.sections s on s.id=l.section_id
  left join public.modules mo on mo.id=s.module_id
  left join public.courses c on c.id=coalesce(r.course_id,mo.course_id)
  left join public.live_events e on e.id=r.event_id
  where (p_target is null or p_target=case when r.lesson_id is not null then 'lesson' when r.course_id is not null then 'course' else 'event' end)
   and (p_course_id is null or c.id=p_course_id)
   and (p_from is null or r.updated_at>=p_from::timestamp at time zone 'America/Sao_Paulo')
   and (p_through is null or r.updated_at<(p_through+1)::timestamp at time zone 'America/Sao_Paulo')
 ), current_page as (
  select * from filtered order by updated_at desc,id limit 20 offset (p_page-1)*20
 )
 select jsonb_build_object(
  'summary',jsonb_build_object('count',count(*),'average',round(avg(f.stars),1),
   'distribution',jsonb_build_array(count(*) filter (where f.stars=1),count(*) filter (where f.stars=2),count(*) filter (where f.stars=3),
    count(*) filter (where f.stars=4),count(*) filter (where f.stars=5))),
  'items',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'target',p.target,'target_title',p.target_title,'course_title',p.course_title,
   'stars',p.stars,'comment',p.comment,'featured',p.featured,'member_name',p.member_name,
   'created_at',p.created_at,'updated_at',p.updated_at) order by p.updated_at desc,p.id)
   from current_page p),'[]'::jsonb),
  'total',count(*),'page',p_page,'page_size',20)
 into result from filtered f;
 return result;
end $$;

-- Só o admin escolhe depoimentos, entre os comentários de curso. A restrição da tabela garante o mesmo.
-- Ligar exige o updated_at que o painel mostrou: se o aluno editou depois, o texto novo não vai ao ar sem ser lido.
create function public.app_admin_rating_feature(p_id uuid,p_featured boolean,p_updated_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare admin_id uuid:=app_private.require_role(array['admin']);r public.ratings;
begin
 if p_featured is null then perform app_private.fail();end if;
 select x.* into r from public.ratings x join public.profiles m on m.id=x.user_id and m.role='member'
  and m.demo=(select demo from public.profiles where id=admin_id)
 where x.id=p_id for update of x;
 if not found then perform app_private.fail('Avaliação indisponível.');end if;
 if p_featured and (r.course_id is null or r.comment='') then perform app_private.fail('Só comentários de curso viram depoimento.');end if;
 if p_featured and r.updated_at is distinct from p_updated_at then perform app_private.fail('O comentário mudou. Confira o texto novo.');end if;
 if r.featured<>p_featured then
  update public.ratings set featured=p_featured where id=p_id;
  perform app_private.audit(admin_id,case when p_featured then 'feature' else 'unfeature' end,'ratings',p_id);
 end if;
 return jsonb_build_object('id',p_id,'featured',p_featured);
end $$;

revoke execute on function public.app_admin_ratings(text,uuid,date,date,integer),public.app_admin_rating_feature(uuid,boolean,timestamptz)
 from public,anon,authenticated,service_role;
grant execute on function public.app_admin_ratings(text,uuid,date,date,integer),public.app_admin_rating_feature(uuid,boolean,timestamptz) to authenticated;

-- Mesma definição de 202611280002_content_delete.sql, com os rótulos de depoimento e a avaliação como alvo.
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
    when 'onboarding_questions' then 'Pergunta do onboarding' when 'installation_brand' then 'Marca da instalação'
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
