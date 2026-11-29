begin;

-- "Pular" de um convite de avaliação, um por aluno, marco e alvo. Sem chave estrangeira no alvo: um item excluído não tem convite.
create table public.rating_prompt_dismissals (
 user_id uuid references public.profiles(id) on delete cascade,
 kind text check (kind in ('course_30','course_done','event')),
 target_id uuid not null,
 created_at timestamptz not null default now(),
 primary key(user_id,kind,target_id)
);
alter table public.rating_prompt_dismissals enable row level security;
revoke all on public.rating_prompt_dismissals from public, anon, authenticated, service_role;

-- No máximo um convite: encontro, conclusão de curso e 30% do curso, nesta ordem.
-- As condições repetem as de app_rate (202611290001_ratings.sql); mudar uma regra lá exige mudar aqui.
create function public.app_rating_prompt()
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=app_private.actor();prompt jsonb;
begin
 if not exists(select 1 from public.profiles where id=u and role='member') then return null;end if;
 -- Com Encontros desligado não há convite de encontro, sem erro.
 if app_private.module_open(u,'live_events') then
  select jsonb_build_object('kind','event','target','event','id',e.id,'title',e.title,'rating',null) into prompt
  from public.live_events e
  where e.status='published' and app_private.entitled(u,e.access_mode,e.plan_ids)
   and e.starts_at+make_interval(mins=>e.duration_minutes) between now()-interval '7 days' and now()
   and (exists(select 1 from public.live_event_rsvps where event_id=e.id and user_id=u) or exists(select 1 from public.live_event_joins where event_id=e.id and user_id=u))
   and not exists(select 1 from public.ratings where user_id=u and event_id=e.id)
   and not exists(select 1 from public.rating_prompt_dismissals where user_id=u and kind='event' and target_id=e.id)
  order by e.starts_at+make_interval(mins=>e.duration_minutes) desc,e.id limit 1;
  if prompt is not null then return prompt;end if;
 end if;
 -- Cursos com alguma aula concluída, com os totais e o acesso da página do curso.
 select jsonb_build_object('kind',x.kind,'target','course','id',x.course_id,'title',x.totals->>'title','rating',
   case when x.kind='course_done' and r.id is not null then jsonb_build_object('stars',r.stars,'comment',r.comment,'featured',r.featured,'updated_at',r.updated_at) end)
 into prompt
 from (
  select c.course_id,c.last_at,c.required_at,c.totals,
   -- Conclusão é ter todas as aulas obrigatórias concluídas, pela contagem exata e não pelo progress_percent arredondado,
   -- o mesmo que libera o certificado; sem obrigatórias, nunca.
   case when (c.totals->>'required_lessons')::integer>0
    and (c.totals->>'completed_required_lessons')::integer=(c.totals->>'required_lessons')::integer then 'course_done' else 'course_30' end kind
  from (
   select co.id course_id,max(lp.completed_at) last_at,app_private.course_json(u,co.id) totals,
    (select max(p.completed_at) from public.lesson_progress p where p.user_id=u and p.lesson_id=any(co.required_lesson_ids)) required_at
   from public.lesson_progress lp join public.lessons l on l.id=lp.lesson_id join public.sections s on s.id=l.section_id
    join public.modules m on m.id=s.module_id join public.courses co on co.id=m.course_id
   where lp.user_id=u and lp.completed_at is not null and l.status='published' and s.status='published' and m.status='published'
   group by co.id
  ) c
 ) x
 left join public.ratings r on r.user_id=u and r.course_id=x.course_id
 -- Como em app_rate: com acesso, aos 30% de todas as aulas ou na conclusão.
 where coalesce((x.totals->>'can_access')::boolean,false)
  and (x.kind='course_done' or (x.totals->>'total_lessons')::integer>0
   and (x.totals->>'completed_lessons')::integer*10>=(x.totals->>'total_lessons')::integer*3)
  -- Pular a conclusão também cala os 30% do curso, mesmo que ele ganhe aulas depois.
  and not exists(select 1 from public.rating_prompt_dismissals where user_id=u and target_id=x.course_id and kind in (x.kind,'course_done'))
  -- Na conclusão, a avaliação feita antes da última aula obrigatória concluída volta preenchida para atualizar.
  and (r.id is null or x.kind='course_done' and r.updated_at<x.required_at)
 order by x.kind='course_done' desc,x.last_at desc,x.course_id limit 1;
 return prompt;
end $$;

create function public.app_rating_prompt_dismiss(p_kind text,p_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=app_private.actor();
begin
 if not exists(select 1 from public.profiles where id=u and role='member') then perform app_private.fail('Somente alunos avaliam.');end if;
 if p_kind is null or p_kind not in ('course_30','course_done','event') or p_id is null then perform app_private.fail();end if;
 perform app_private.throttle(u,'rating',30);
 insert into public.rating_prompt_dismissals(user_id,kind,target_id) values(u,p_kind,p_id) on conflict do nothing;
end $$;

revoke execute on function public.app_rating_prompt(),public.app_rating_prompt_dismiss(text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.app_rating_prompt(),public.app_rating_prompt_dismiss(text,uuid) to authenticated;

-- Recriada a partir de 202611290001_ratings.sql. O export do titular ganha as dispensas de convite.
create or replace function public.app_export_data() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  data jsonb := app_private.export_data_before_ranking();
  viewer uuid := auth.uid();
begin
  return data || jsonb_build_object('ranking_events', coalesce((
    select jsonb_agg(jsonb_build_object('kind', e.kind, 'occurred_at', e.occurred_at,
      'relation', case when e.recipient_id = viewer then 'recipient' else 'actor' end)
      order by e.occurred_at, e.kind, e.recipient_id = viewer desc)
    from app_private.ranking_events e where e.recipient_id = viewer or e.actor_id = viewer
  ), '[]'::jsonb), 'ratings', coalesce((
    select jsonb_agg(jsonb_build_object('target', case when r.lesson_id is not null then 'lesson' when r.course_id is not null then 'course' else 'event' end,
      'target_id', coalesce(r.lesson_id, r.course_id, r.event_id), 'stars', r.stars, 'comment', r.comment, 'featured', r.featured,
      'created_at', r.created_at, 'updated_at', r.updated_at) order by r.created_at, r.id)
    from public.ratings r where r.user_id = viewer
  ), '[]'::jsonb), 'live_event_joins', coalesce((
    select jsonb_agg(jsonb_build_object('event_id', j.event_id, 'first_at', j.first_at) order by j.first_at, j.event_id)
    from public.live_event_joins j where j.user_id = viewer
  ), '[]'::jsonb), 'rating_prompt_dismissals', coalesce((
    select jsonb_agg(jsonb_build_object('kind', d.kind, 'target_id', d.target_id, 'created_at', d.created_at) order by d.created_at, d.kind, d.target_id)
    from public.rating_prompt_dismissals d where d.user_id = viewer
  ), '[]'::jsonb));
end $$;
revoke execute on function public.app_export_data() from public,anon,authenticated,service_role;
grant execute on function public.app_export_data() to authenticated;

notify pgrst, 'reload schema';

commit;
