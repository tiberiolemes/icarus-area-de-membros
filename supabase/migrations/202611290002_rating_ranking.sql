begin;

-- 2.14.0: avaliar aula, encontro e curso vale pontos no ranking, uma vez por item e qualquer que seja a nota.
alter table app_private.ranking_events drop constraint ranking_events_kind_check,
  add constraint ranking_events_kind_check
  check (kind in ('post', 'reply', 'like', 'lesson', 'certificate', 'rating_lesson', 'rating_course', 'rating_event'));

-- Recriada a partir de 202611230033_ranking.sql com os tipos de avaliação.
create or replace function app_private.record_ranking_event()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  action_kind text := tg_argv[0];
  recipient uuid;
  source uuid;
  event_actor uuid;
begin
  case action_kind
    when 'post', 'reply' then
      recipient := new.author_id;
      source := new.id;
    when 'like' then
      select p.author_id into recipient from public.posts p
      where p.id = new.post_id and p.status = 'approved';
      source := new.post_id;
      event_actor := new.actor_id;
      if recipient is null or event_actor = recipient then return new; end if;
    when 'lesson' then
      recipient := new.user_id;
      source := new.lesson_id;
    when 'certificate' then
      recipient := new.user_id;
      source := new.id;
    when 'rating_lesson', 'rating_course', 'rating_event' then
      recipient := new.user_id;
      source := coalesce(new.lesson_id, new.course_id, new.event_id);
  end case;
  insert into app_private.ranking_events(kind, recipient_id, source_id, actor_id)
  select action_kind, member.id, source, author.id
  from public.profiles member
  join public.profiles author on author.id = coalesce(event_actor, recipient)
  where member.id = recipient and member.role = 'member' and author.role = 'member'
    and not member.suspended and not author.suspended and member.demo = author.demo
  on conflict do nothing;
  return new;
end $$;
revoke all on function app_private.record_ranking_event() from public, anon, authenticated, service_role;

-- app_rate insere uma linha só por aluno e alvo; atualizar a nota não dispara estes gatilhos.
create trigger ranking_rating_lesson after insert on public.ratings
for each row when (new.lesson_id is not null)
execute function app_private.record_ranking_event('rating_lesson');
create trigger ranking_rating_course after insert on public.ratings
for each row when (new.course_id is not null)
execute function app_private.record_ranking_event('rating_course');
create trigger ranking_rating_event after insert on public.ratings
for each row when (new.event_id is not null)
execute function app_private.record_ranking_event('rating_event');

-- Recriada a partir de 202611250004_installation_modules.sql com as regras e a validade das avaliações.
create or replace function public.app_ranking(p_period text, p_page integer, p_from date, p_through date)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  viewer uuid := app_private.actor();
  viewer_role text;
  viewer_demo boolean;
  zone constant text := 'America/Sao_Paulo';
  days daterange;
  period_start timestamptz;
  period_end timestamptz;
begin
  perform app_private.require_module(viewer, 'ranking');
  if p_period is null or p_period not in ('current','previous','overall','today','yesterday','7d','14d','30d','90d','year','last_year','custom')
    or (p_period='overall' and (p_from is not null or p_through is not null))
    or p_page is null or p_page not between 1 and 100000 then
    perform app_private.fail('Período ou página inválidos.');
  end if;
  perform app_private.throttle(viewer, 'ranking', 60);
  select role, demo into viewer_role, viewer_demo from public.profiles where id = viewer;
  if p_period is distinct from 'overall' then
    days := app_private.report_days(p_period,p_from,p_through);
    period_start := lower(days)::timestamp at time zone zone;
    -- Current competition closes on the first of next month; the event query still stops at now().
    period_end := (case when p_period='current' then lower(days)::timestamp + interval '1 month'
                    else upper(days)::timestamp end) at time zone zone;
  end if;

  return (
    with rules(kind, points, sort) as (values
      ('post', 5, 1), ('reply', 3, 2), ('like', 1, 3), ('lesson', 8, 4), ('certificate', 15, 5),
      ('rating_lesson', 2, 6), ('rating_event', 3, 7), ('rating_course', 10, 8)
    ), totals as (
      select e.recipient_id, sum(rules.points) as points
      from app_private.ranking_events e
      join rules using (kind)
      join public.profiles member on member.id = e.recipient_id
        and member.role = 'member' and not member.suspended and member.demo = viewer_demo
      where e.occurred_at <= now()
        and (period_start is null or e.occurred_at >= period_start)
        and (period_end is null or e.occurred_at < period_end)
        and case e.kind
          when 'post' then exists (
            select from public.posts p join public.spaces s on s.id = p.space_id
            where p.id = e.source_id and p.author_id = e.recipient_id
              and p.status = 'approved' and s.status = 'published'
          )
          when 'reply' then exists (
            select from public.replies r join public.posts p on p.id = r.post_id
            join public.spaces s on s.id = p.space_id
            where r.id = e.source_id and r.author_id = e.recipient_id
              and r.status = 'approved' and p.status = 'approved' and s.status = 'published'
          )
          when 'like' then exists (
            select from public.votes v join public.posts p on p.id = v.post_id
            join public.spaces s on s.id = p.space_id
            join public.profiles a on a.id = v.actor_id
            where v.post_id = e.source_id and v.actor_id = e.actor_id and p.author_id = e.recipient_id
              and p.status = 'approved' and s.status = 'published'
              and a.role = 'member' and not a.suspended and a.demo = viewer_demo
          )
          when 'lesson' then exists (
            select from public.lesson_progress l where l.lesson_id = e.source_id
              and l.user_id = e.recipient_id and l.completed_at is not null
          )
          when 'certificate' then exists (
            select from public.certificates c where c.id = e.source_id
              and c.user_id = e.recipient_id and c.revoked_at is null
          )
          -- A avaliação sai em cascata com o alvo ou a conta; sem ela, o ponto deixa de contar.
          when 'rating_lesson' then exists (
            select from public.ratings r where r.lesson_id = e.source_id and r.user_id = e.recipient_id
          )
          when 'rating_course' then exists (
            select from public.ratings r where r.course_id = e.source_id and r.user_id = e.recipient_id
          )
          when 'rating_event' then exists (
            select from public.ratings r where r.event_id = e.source_id and r.user_id = e.recipient_id
          )
        end
      group by e.recipient_id
    ), positions as (
      select *, rank() over (order by points desc) as position,
        count(*) over (partition by points) > 1 as tied
      from totals
    ), entries as (
      select t.*, (position <= 3 and not tied) as on_podium,
        jsonb_build_object('position', position, 'points', points, 'tied', tied,
          'is_self', recipient_id = viewer) as entry
      from positions t
    ), page_rows as (
      select recipient_id, position, entry from entries where not on_podium
      order by position, recipient_id limit 20 offset (p_page - 1) * 20
    )
    select jsonb_build_object(
      'starts_at', period_start, 'ends_at', period_end, 'time_zone', zone,
      'prizes', null,
      'rules', (select jsonb_object_agg(kind, points order by sort) from rules),
      'podium', coalesce((select jsonb_agg(entry order by position) from entries where on_podium), '[]'::jsonb),
      'own', case when viewer_role <> 'member' then jsonb_build_object('status', 'excluded')
        else coalesce((select jsonb_build_object('status', 'ranked', 'position', position,
          'points', points, 'tied', tied) from entries where recipient_id = viewer),
          jsonb_build_object('status', 'unranked')) end,
      'items', coalesce((select jsonb_agg(entry order by position, recipient_id) from page_rows), '[]'::jsonb),
      'page', p_page, 'total', (select count(*) from entries where not on_podium)
    )
  );
end $$;
revoke all on function public.app_ranking(text, integer, date, date) from public, anon, authenticated, service_role;
grant execute on function public.app_ranking(text, integer, date, date) to authenticated;

-- Recriada a partir de 202611280002_content_delete.sql: o resumo conta também as avaliações das aulas, que saem com elas.
create or replace function public.app_admin_delete_preview(p_entity text,p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare s record;present boolean;begin
 if p_entity is null or p_entity not in ('lessons','sections','modules','materials','material_folders') then perform app_private.fail('Esta entidade não pode ser excluída.');end if;
 perform app_private.require_role(app_private.entity_roles(p_entity));
 execute format('select exists(select 1 from public.%I where id=$1)',p_entity) into present using p_id;
 if not present then perform app_private.fail('Registro indisponível.');end if;
 select * into s from app_private.delete_scope(p_entity,p_id);
 -- A seção automática não aparece no painel; a exclusão a apaga, mas o resumo não a conta.
 return jsonb_build_object('sections',(select count(*) from public.sections where id=any(s.section_ids) and not is_default),'lessons',cardinality(s.lesson_ids),'materials',cardinality(s.material_ids),
  'folders',cardinality(array_remove(s.folder_ids,p_id)),
  'students',(select count(distinct user_id) from public.lesson_progress where lesson_id=any(s.lesson_ids)),
  'comments',(select count(*) from public.lesson_comments where lesson_id=any(s.lesson_ids)),
  'ratings',(select count(*) from public.ratings where lesson_id=any(s.lesson_ids)),
  'linked_materials',(select count(distinct material_id) from public.material_lessons where material_id=any(s.material_ids)),
  'orphaned_materials',cardinality(s.orphan_ids));
end $$;
revoke execute on function public.app_admin_delete_preview(text,uuid) from public, anon, authenticated, service_role;
grant execute on function public.app_admin_delete_preview(text,uuid) to authenticated;

-- Recriada a partir de 202611280002_content_delete.sql: os pontos da avaliação da aula saem com ela.
create or replace function public.app_admin_delete(p_actor_id uuid,p_entity text,p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare item_name text;s record;paths text[];begin
 if p_entity is null or p_entity not in ('lessons','sections','modules','materials','material_folders') then perform app_private.fail('Esta entidade não pode ser excluída.');end if;
 perform app_private.service_actor(p_actor_id);
 if not app_private.is_staff(p_actor_id,app_private.entity_roles(p_entity)) then perform app_private.fail();end if;
 perform app_private.throttle(p_actor_id,'content_delete',20);
 -- Trava o item antes de juntar o que está abaixo dele: quem cria um filho ao mesmo tempo espera e depois falha na chave estrangeira.
 execute format('select %I from public.%I where id=$1 for update',case when p_entity in ('materials','material_folders') then 'name' else 'title' end,p_entity) into item_name using p_id;
 if item_name is null then perform app_private.fail('Registro indisponível.');end if;
 select * into s from app_private.delete_scope(p_entity,p_id);
 perform 1 from public.sections where id=any(s.section_ids) for update;
 perform 1 from public.lessons where id=any(s.lesson_ids) for update;
 perform 1 from public.material_folders where id=any(s.folder_ids) for update;
 perform 1 from public.materials where id=any(s.material_ids) for update;
 -- Só os caminhos que o upload gerou para estes registros; storage_path de linha antiga pode apontar para arquivo de outro registro.
 paths:=array(select distinct path from public.uploads where lesson_id=any(s.lesson_ids) or material_id=any(s.material_ids) order by path);
 -- Sem chave estrangeira: aviso de comentário aprovado e pontos de ranking da aula e da avaliação dela.
 delete from public.notifications where event_key='lesson_comment_approved' and source_id in (select id from public.lesson_comments where lesson_id=any(s.lesson_ids));
 delete from app_private.ranking_events where kind in ('lesson','rating_lesson') and source_id=any(s.lesson_ids);
 delete from public.lesson_comments where lesson_id=any(s.lesson_ids);
 delete from public.lesson_checklist_items where lesson_id=any(s.lesson_ids);
 delete from public.lesson_presentations where lesson_id=any(s.lesson_ids);
 delete from public.lesson_progress where lesson_id=any(s.lesson_ids);
 delete from public.lesson_favorites where lesson_id=any(s.lesson_ids);
 delete from public.lesson_notes where lesson_id=any(s.lesson_ids);
 delete from public.uploads where lesson_id=any(s.lesson_ids) or material_id=any(s.material_ids);
 -- material_lessons sai em cascata com aulas e materiais.
 delete from public.lessons where id=any(s.lesson_ids);
 delete from public.sections where id=any(s.section_ids);
 -- O aviso de lançamento também aponta para o lançamento sem chave estrangeira.
 delete from public.notifications where event_key='catalog_launch' and source_id in (select id from app_private.catalog_launches where p_entity='modules' and module_id=p_id);
 delete from app_private.catalog_launch_signups where launch_id in (select id from app_private.catalog_launches where p_entity='modules' and module_id=p_id);
 delete from app_private.catalog_launches where p_entity='modules' and module_id=p_id;
 delete from public.modules where p_entity='modules' and id=p_id;
 delete from public.materials where id=any(s.material_ids);
 delete from public.material_folders where id=any(s.folder_ids);
 -- Sem subir curriculum_version, para ninguém ganhar segundo certificado; a ordem fica igual à do refresh_curriculum.
 update public.courses set required_lesson_ids=array(select x from unnest(required_lesson_ids) with ordinality u(x,n) where x<>all(s.lesson_ids) order by n)
  where required_lesson_ids&&s.lesson_ids;
 -- Como no desvínculo: sem aula, volta para rascunho; arquivado continua arquivado e restaura como rascunho.
 update public.materials set status=case when status='archived' then status else 'draft' end,previous_status=case when status='archived' then 'draft' else previous_status end
  where id=any(s.orphan_ids) and not exists(select 1 from public.material_lessons ml where ml.material_id=materials.id);
 perform app_private.audit(p_actor_id,'delete',p_entity,p_id,item_name);
 return jsonb_build_object('id',p_id,'paths',to_jsonb(paths));
end $$;
revoke execute on function public.app_admin_delete(uuid,text,uuid) from public, anon, authenticated, service_role;
grant execute on function public.app_admin_delete(uuid,text,uuid) to service_role;

notify pgrst, 'reload schema';

commit;
