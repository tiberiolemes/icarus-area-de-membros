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
  select c.course_id,c.last_done,c.totals,
   case when (c.totals->>'completed_lessons')::integer=(c.totals->>'total_lessons')::integer then 'course_done' else 'course_30' end kind
  from (
   select m.course_id,max(lp.completed_at) last_done,app_private.course_json(u,m.course_id) totals
   from public.lesson_progress lp join public.lessons l on l.id=lp.lesson_id join public.sections s on s.id=l.section_id join public.modules m on m.id=s.module_id
   where lp.user_id=u and lp.completed_at is not null and l.status='published' and s.status='published' and m.status='published'
   group by m.course_id
  ) c
  where coalesce((c.totals->>'can_access')::boolean,false) and (c.totals->>'total_lessons')::integer>0
   and (c.totals->>'completed_lessons')::integer*10>=(c.totals->>'total_lessons')::integer*3
 ) x
 left join public.ratings r on r.user_id=u and r.course_id=x.course_id
 where not exists(select 1 from public.rating_prompt_dismissals where user_id=u and kind=x.kind and target_id=x.course_id)
  -- Na conclusão, a avaliação feita antes da última aula concluída volta preenchida para atualizar.
  and (r.id is null or x.kind='course_done' and r.updated_at<x.last_done)
 order by x.kind='course_done' desc,x.last_done desc,x.course_id limit 1;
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

notify pgrst, 'reload schema';

commit;
