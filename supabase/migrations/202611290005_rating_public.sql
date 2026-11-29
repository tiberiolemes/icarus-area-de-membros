begin;

-- Média pública do curso: só com 5 avaliações ou mais. Contam só avaliações de quem hoje é aluno (role member),
-- não suspenso e com demo igual ao de quem vê, como o ranking (202611290002) e o painel (202611290004).
create function app_private.course_rating(p_actor uuid,p_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select case when count(*)>=5 then jsonb_build_object('average',round(avg(r.stars),1),'count',count(*)) end
 from public.ratings r join public.profiles m on m.id=r.user_id and m.role='member' and not m.suspended
  and m.demo=(select demo from public.profiles where id=p_actor)
 where r.course_id=p_id
$$;
revoke execute on function app_private.course_rating(uuid,uuid) from public,anon,authenticated,service_role;

-- Recriada a partir de 202611230015_certificate_eligibility.sql com a média pública em `rating` e a contagem exata das
-- obrigatórias concluídas em `completed_required_lessons`: progress_percent é arredondado e 199 de 200 já mostra 100.
create or replace function app_private.course_json(p_actor uuid,p_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',c.id,'slug',c.slug,'title',c.title,'description',c.description,'cover_url',c.cover_url,'status',c.status,'access_mode',c.access_mode,'plan_ids',c.plan_ids,'certificate_enabled',c.certificate_enabled,
 'required_lessons',cardinality(c.required_lesson_ids),'completed_required_lessons',r.done,'total_lessons',q.total,'completed_lessons',q.done,'progress_percent',case when cardinality(c.required_lesson_ids)>0 then round(100.0*r.done/cardinality(c.required_lesson_ids)) else 0 end,'duration_seconds',q.duration,'can_access',app_private.course_access(p_actor,c.id),'rating',app_private.course_rating(p_actor,c.id))||(app_private.certificate_eligibility(p_actor,c.id)-'certificate_code')
 from public.courses c cross join lateral(select count(*) total,count(*) filter(where lp.completed_at is not null) done,coalesce(sum(l.duration_seconds),0) duration from public.lessons l join public.sections s on s.id=l.section_id join public.modules m on m.id=s.module_id left join public.lesson_progress lp on lp.lesson_id=l.id and lp.user_id=p_actor where m.course_id=c.id and l.status='published' and s.status='published' and m.status='published')q
 cross join lateral(select count(*) done from public.lesson_progress lp where lp.user_id=p_actor and lp.lesson_id=any(c.required_lesson_ids) and lp.completed_at is not null)r where c.id=p_id
$$;
revoke execute on function app_private.course_json(uuid,uuid) from public,anon,authenticated;

-- Recriada a partir de 202611230040_course_showcase.sql: os cartões da página ganham a média pública em `rating`.
create or replace function public.app_catalog_showcase(p_query text default '', p_page integer default 1,
  p_filter text default 'all', p_sort text default 'recent') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  member_id uuid := app_private.actor();
  result jsonb;
begin
  if p_query is null or length(p_query)>200 or p_page is null or p_page not between 1 and 100000
    or p_filter is null or p_filter not in ('all','ongoing','completed','restricted')
    or p_sort is null or p_sort not in ('recent','progress','title','duration') then
    perform app_private.fail('Filtro de cursos inválido.');
  end if;

  with courses as materialized (
    select c.id,c.slug,c.title,c.description,(c.cover_url is not null) as has_cover,c.created_at,
      app_private.course_access(member_id,c.id) as can_access,
      stats.*,
      case when stats.total_lessons=0 then 0
        else round(100.0*stats.completed_lessons/stats.total_lessons) end as progress_percent
    from public.courses c cross join lateral (
      select count(distinct m.id) as module_count,count(l.id) as total_lessons,
        coalesce(sum(l.duration_seconds),0) as duration_seconds,
        count(p.completed_at) as completed_lessons,
        max(p.updated_at) filter(where (p.position_seconds>0 or p.completed_at is not null)
          and app_private.lesson_access(member_id,l.id)) as last_activity
      from public.modules m
      left join public.sections s on s.module_id=m.id and s.status='published'
      left join public.lessons l on l.section_id=s.id and l.status='published'
      left join public.lesson_progress p on p.lesson_id=l.id and p.user_id=member_id
      where m.course_id=c.id and m.status='published'
    ) stats where c.status='published'
  ), classified as materialized (
    select c.*,case when not can_access then 'restricted'
      when total_lessons>0 and completed_lessons=total_lessons then 'completed'
      when last_activity is not null then 'ongoing' else 'available' end as state
    from courses c
  ), searched as materialized (
    select * from classified where p_query='' or strpos(lower(title),lower(p_query))>0
      or strpos(lower(description),lower(p_query))>0
  ), filtered as (
    select * from searched where p_filter='all' or state=p_filter
  ), page_rows as (
    select id,row_number() over(order by
      case when p_sort='recent' then created_at end desc,
      case when p_sort='progress' then progress_percent end desc,
      case when p_sort='duration' then duration_seconds end desc,
      lower(title),id) as rank
    from filtered order by rank limit 20 offset (p_page-1)*20
  ), latest as (
    select id from classified where state='ongoing'
      and exists (
        select 1 from public.modules m join public.sections s on s.module_id=m.id
        join public.lessons l on l.section_id=s.id
        left join public.lesson_progress p on p.lesson_id=l.id and p.user_id=member_id
        where m.course_id=classified.id and m.status='published' and s.status='published' and l.status='published'
          and p.completed_at is null and app_private.lesson_access(member_id,l.id)
      )
    order by last_activity desc,id limit 1
  ), cards as materialized (
    select c.id,(to_jsonb(c)-'last_activity'-'created_at') || jsonb_build_object('target',lesson.target,
      'rating',app_private.course_rating(member_id,c.id)) as card
    from classified c left join lateral (
      select jsonb_build_object('id',l.id,'title',l.title,'module_slug',m.slug,'module_title',m.title,
        'position_seconds',coalesce(p.position_seconds,0)) as target
      from public.modules m join public.sections s on s.module_id=m.id join public.lessons l on l.section_id=s.id
      left join public.lesson_progress p on p.lesson_id=l.id and p.user_id=member_id
      where c.can_access and m.course_id=c.id and m.status='published' and s.status='published'
        and l.status='published' and app_private.lesson_access(member_id,l.id)
        and (c.state='completed' or p.completed_at is null)
      order by case when c.state='ongoing' and p.position_seconds>0 then p.updated_at end desc nulls last,
        m.order_index,m.id,s.order_index,s.id,l.order_index,l.id limit 1
    ) lesson on true where c.id in (select id from page_rows union select id from latest)
  )
  select jsonb_build_object('resume',(select card from cards join latest using(id)),
    'counts',(select jsonb_build_object('all',count(*),'ongoing',count(*) filter(where state='ongoing'),
      'completed',count(*) filter(where state='completed'),'restricted',count(*) filter(where state='restricted')) from searched),
    'items',coalesce((select jsonb_agg(card order by rank) from cards join page_rows using(id)),'[]'::jsonb),
    'total',(select count(*) from filtered),'page',p_page,'page_size',20) into result;
  return result;
end $$;
revoke all on function public.app_catalog_showcase(text,integer,text,text) from public,anon,authenticated,service_role;
grant execute on function public.app_catalog_showcase(text,integer,text,text) to authenticated;

-- Até 6 depoimentos que o admin marcou, da última edição mais recente para a mais antiga, com os mesmos autores da média.
-- Mesma visibilidade da página do curso (app_course, 202611260015): publicado para todos, rascunho só para admin e instrutor.
create function public.app_course_testimonials(p_course_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=app_private.actor();
begin
 if not exists(select 1 from public.courses where id=p_course_id and (status='published' or app_private.is_staff(u,array['admin','instructor']))) then
  perform app_private.fail('Curso indisponível.');
 end if;
 return coalesce((select jsonb_agg(jsonb_build_object('stars',t.stars,'comment',t.comment,'name',t.name) order by t.updated_at desc,t.id)
  from (
   -- Primeiro nome e inicial do sobrenome, como diz o aviso do formulário de avaliação.
   select r.id,r.stars,r.comment,r.updated_at,
    n.parts[1]||case when cardinality(n.parts)>1 then ' '||upper(left(n.parts[cardinality(n.parts)],1))||'.' else '' end as name
   from public.ratings r
   join public.profiles m on m.id=r.user_id and m.role='member' and not m.suspended
    and m.demo=(select demo from public.profiles where id=u)
   cross join lateral (select regexp_split_to_array(btrim(m.full_name),'\s+') as parts) n
   where r.course_id=p_course_id and r.featured
   order by r.updated_at desc,r.id limit 6
  ) t),'[]'::jsonb);
end $$;
revoke execute on function public.app_course_testimonials(uuid) from public,anon,authenticated,service_role;
grant execute on function public.app_course_testimonials(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;
