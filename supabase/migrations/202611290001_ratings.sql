begin;

-- Avaliação de 1 a 5 estrelas de uma aula, um curso ou um encontro, uma por aluno e alvo. Leitura e gravação só pelas RPCs.
create table public.ratings (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 lesson_id uuid references public.lessons(id) on delete cascade,
 course_id uuid references public.courses(id) on delete cascade,
 event_id uuid references public.live_events(id) on delete cascade,
 stars smallint not null check (stars between 1 and 5),
 comment text not null default '' check (length(comment) <= 2000),
 featured boolean not null default false,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check (num_nonnulls(lesson_id, course_id, event_id) = 1),
 check (not featured or (course_id is not null and comment <> ''))
);
-- O alvo vem primeiro para servir também à cascata e às contas por item.
create unique index ratings_lesson on public.ratings(lesson_id, user_id) where lesson_id is not null;
create unique index ratings_course on public.ratings(course_id, user_id) where course_id is not null;
create unique index ratings_event on public.ratings(event_id, user_id) where event_id is not null;
-- Por aluno: cascata da exclusão da conta, export do titular, app_my_rating e o convite.
create index ratings_user on public.ratings(user_id);

-- Quem pediu o link da sala, para saber quem pode avaliar o encontro. O Icarus não sabe quando a pessoa sai da sala.
create table public.live_event_joins (
 event_id uuid references public.live_events(id) on delete cascade,
 user_id uuid references public.profiles(id) on delete cascade,
 first_at timestamptz not null default now(),
 primary key(event_id, user_id)
);
create index live_event_joins_user on public.live_event_joins(user_id);
alter table public.ratings enable row level security;
alter table public.live_event_joins enable row level security;
revoke all on public.ratings, public.live_event_joins from public, anon, authenticated, service_role;

-- Recriada a partir de 202611250004_installation_modules.sql. O link da sala entregue grava a entrada; a gravação não conta.
create or replace function public.app_live_event_link(p_id uuid,p_recording boolean)
returns text language plpgsql security definer set search_path='' as $$
declare u uuid:=app_private.actor(); link text;
begin
 perform app_private.require_module(u,'live_events');
 select case when p_recording then recording_url when p_recording=false then meeting_url end into link
 from public.live_events where id=p_id and status='published'
  and app_private.entitled(u,access_mode,plan_ids)
  and (p_recording = (starts_at + make_interval(mins=>duration_minutes)<=now()));
 if link is null then perform app_private.fail('Link indisponível para este encontro.');end if;
 if not p_recording then
  insert into public.live_event_joins(event_id,user_id) values(p_id,u) on conflict do nothing;
 end if;
 return link;
end $$;

create function public.app_rate(p_target text,p_id uuid,p_stars integer,p_comment text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=app_private.actor();c text:=app_private.trim_lesson_engagement_text(p_comment);
 lesson uuid:=case when p_target='lesson' then p_id end;course uuid:=case when p_target='course' then p_id end;
 event uuid:=case when p_target='event' then p_id end;totals jsonb;r public.ratings;created boolean;
begin
 if not exists(select 1 from public.profiles where id=u and role='member') then perform app_private.fail('Somente alunos avaliam.');end if;
 perform app_private.throttle(u,'rating',30);
 if num_nonnulls(lesson,course,event)=0 then perform app_private.fail();end if;
 if p_stars is null or p_stars not between 1 and 5 then perform app_private.fail('Escolha de 1 a 5 estrelas.');end if;
 if length(c)>2000 then perform app_private.fail('Comentário com até 2.000 caracteres.');end if;
 -- Avaliar exige o acesso de agora ao item, como comentários, notas e favoritos da aula.
 if lesson is not null then
  if not app_private.lesson_access(u,lesson) then perform app_private.fail('Você não tem acesso a este conteúdo.');end if;
  if not exists(select 1 from public.lesson_progress where user_id=u and lesson_id=lesson and completed_at is not null) then
   perform app_private.fail('Conclua a aula para avaliar.');
  end if;
 end if;
 if course is not null then
  -- Mesmos totais da página do curso, com as aulas publicadas em seção e módulo publicados.
  totals:=app_private.course_json(u,course);
  if not coalesce((totals->>'can_access')::boolean,false) then perform app_private.fail('Você não tem acesso a este conteúdo.');end if;
  -- Libera aos 30% de todas as aulas ou na conclusão, com todas as obrigatórias concluídas pela contagem exata.
  if not coalesce((totals->>'total_lessons')::integer>0 and (totals->>'completed_lessons')::integer*10>=(totals->>'total_lessons')::integer*3
   or (totals->>'required_lessons')::integer>0 and (totals->>'completed_required_lessons')::integer=(totals->>'required_lessons')::integer,false) then
   perform app_private.fail('Avalie o curso a partir de 30% das aulas concluídas.');
  end if;
 end if;
 if event is not null then
  perform app_private.require_module(u,'live_events');
  if not exists(select 1 from public.live_events where id=event and app_private.entitled(u,access_mode,plan_ids)) then
   perform app_private.fail('Você não tem acesso a este conteúdo.');
  end if;
  if not exists(select 1 from public.live_events e where e.id=event and e.status='published'
   and e.starts_at+make_interval(mins=>e.duration_minutes) between now()-interval '7 days' and now()
   and (exists(select 1 from public.live_event_rsvps where event_id=e.id and user_id=u) or exists(select 1 from public.live_event_joins where event_id=e.id and user_id=u))) then
   perform app_private.fail('A avaliação deste encontro não está disponível.');
  end if;
 end if;
 perform app_private.lock_lesson_engagement_actor(u);
 -- Com duas abas ao mesmo tempo, a segunda espera a primeira, não insere e cai na atualização, sem contar como primeira.
 insert into public.ratings(user_id,lesson_id,course_id,event_id,stars,comment) values(u,lesson,course,event,p_stars,coalesce(c,''))
 on conflict do nothing returning * into r;
 created:=found;
 if not created then
  update public.ratings set stars=p_stars,comment=coalesce(c,comment),featured=featured and coalesce(c,comment)=comment,updated_at=now()
  where user_id=u and (lesson_id=lesson or course_id=course or event_id=event) returning * into r;
 end if;
 return jsonb_build_object('id',r.id,'target',p_target,'stars',r.stars,'comment',r.comment,'featured',r.featured,'first',created);
end $$;

create function public.app_my_rating(p_target text,p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=app_private.actor();
begin
 return (select jsonb_build_object('stars',r.stars,'comment',r.comment,'featured',r.featured,'updated_at',r.updated_at) from public.ratings r
  where r.user_id=u and (r.lesson_id=p_id and p_target='lesson' or r.course_id=p_id and p_target='course' or r.event_id=p_id and p_target='event'));
end $$;

-- Recriada a partir de 202611230033_ranking.sql. O export do titular ganha as próprias avaliações e as entradas em encontros.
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
  ), '[]'::jsonb));
end $$;

revoke execute on function public.app_live_event_link(uuid,boolean),public.app_rate(text,uuid,integer,text),public.app_my_rating(text,uuid)
 from public,anon,authenticated,service_role;
revoke execute on function public.app_export_data() from public,anon,authenticated,service_role;
grant execute on function public.app_export_data() to authenticated;
grant execute on function public.app_live_event_link(uuid,boolean),public.app_rate(text,uuid,integer,text),public.app_my_rating(text,uuid)
 to authenticated;

notify pgrst, 'reload schema';

commit;
