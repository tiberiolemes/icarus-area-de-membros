begin;

-- Portal público: o visitante sem conta vê o catálogo, a página do curso e as aulas de prévia. Com o portal desligado
-- (o padrão), as RPCs do visitante e a mídia de prévia recusam com "Portal indisponível." antes de qualquer outra regra.

-- Texto puro para o resumo do cartão e da imagem: tags viram espaço, as entidades comuns são decodificadas (&amp; por
-- último, para não decodificar duas vezes) e o que passa de p_max termina em reticências.
create function app_private.plain_text(p_html text,p_max integer) returns text language sql immutable set search_path='' as $$
 select case when char_length(t)>p_max then left(t,p_max-1)||'…' else t end
 from (select btrim(regexp_replace(replace(replace(replace(replace(replace(replace(regexp_replace(coalesce(p_html,''),'<[^>]*>',' ','g'),
  '&nbsp;',' '),'&lt;','<'),'&gt;','>'),'&quot;','"'),'&#39;',''''),'&amp;','&'),'\s+',' ','g')) t) x
$$;

-- Curso público: portal ligado, curso publicado e fora de Esconder do portal público.
create function app_private.portal_course(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select app_private.portal_open() and exists(select 1 from public.courses where id=p_id and status='published' and not portal_hidden)
$$;
-- Prévia visível: aula marcada como prévia, com aula, seção e módulo publicados, num curso público.
create function app_private.portal_preview(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.lessons l join public.sections s on s.id=l.section_id join public.modules m on m.id=s.module_id
  where l.id=p_id and l.is_preview and l.status='published' and s.status='published' and m.status='published' and app_private.portal_course(m.course_id))
$$;

-- Recriada a partir de 202611290005_rating_public.sql. O visitante (p_actor nulo) conta os alunos fora da demonstração;
-- antes, sem perfil, a comparação com demo nula não contava ninguém.
create or replace function app_private.course_rating(p_actor uuid,p_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select case when count(*)>=5 then jsonb_build_object('average',round(avg(r.stars),1),'count',count(*)) end
 from public.ratings r join public.profiles m on m.id=r.user_id and m.role='member' and not m.suspended
  and m.demo=coalesce((select demo from public.profiles where id=p_actor),false)
 where r.course_id=p_id
$$;
revoke execute on function app_private.course_rating(uuid,uuid) from public,anon,authenticated,service_role;

-- A consulta de app_course_testimonials (202611290005_rating_public.sql), com o mesmo coalesce de course_rating para o visitante.
create function app_private.course_testimonials(p_actor uuid,p_course_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce((select jsonb_agg(jsonb_build_object('stars',t.stars,'comment',t.comment,'name',t.name) order by t.updated_at desc,t.id)
  from (
   -- Primeiro nome e inicial do sobrenome, como diz o aviso do formulário de avaliação.
   select r.id,r.stars,r.comment,r.updated_at,
    n.parts[1]||case when cardinality(n.parts)>1 then ' '||upper(left(n.parts[cardinality(n.parts)],1))||'.' else '' end as name
   from public.ratings r
   join public.profiles m on m.id=r.user_id and m.role='member' and not m.suspended
    and m.demo=coalesce((select demo from public.profiles where id=p_actor),false)
   cross join lateral (select regexp_split_to_array(btrim(m.full_name),'\s+') as parts) n
   where r.course_id=p_course_id and r.featured
   order by r.updated_at desc,r.id limit 6
  ) t),'[]'::jsonb)
$$;

-- Recriada a partir de 202611290005_rating_public.sql: a consulta passa para app_private.course_testimonials, sem outra mudança.
create or replace function public.app_course_testimonials(p_course_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=app_private.actor();
begin
 if not exists(select 1 from public.courses where id=p_course_id and (status='published' or app_private.is_staff(u,array['admin','instructor']))) then
  perform app_private.fail('Curso indisponível.');
 end if;
 return app_private.course_testimonials(u,p_course_id);
end $$;
revoke execute on function public.app_course_testimonials(uuid) from public,anon,authenticated,service_role;
grant execute on function public.app_course_testimonials(uuid) to authenticated;

-- Recriada a partir de 202611290006_plan_listed.sql. O visitante (p_actor nulo) também recebe os planos que liberam;
-- com ator, continua exigindo aluno não suspenso, então a equipe segue com a lista vazia.
create or replace function app_private.unlock_plans(p_actor uuid,p_locked boolean,p_mode text,p_plan_ids uuid[]) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'slug',p.slug,'name',p.name,'price_cents',p.price_cents,'access_months',p.access_months,'interest_free',p.interest_free) order by p.price_cents,p.name,p.id),'[]'::jsonb)
 from public.plans p
 where p_locked and p_mode='plans' and p.id=any(p_plan_ids) and p.active and p.price_cents>0
  and (p_actor is null or exists(select 1 from public.profiles where id=p_actor and role='member' and not suspended))
$$;

-- PortalCard: contagens e duração só do que está publicado, capa só com o envio pronto e a nota do visitante.
create function app_private.portal_card(p_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('slug',c.slug,'title',c.title,'summary',app_private.plain_text(c.description,160),
  'cover_id',(select u.id from public.uploads u where u.course_id=c.id and u.path=c.cover_url and u.state='ready'),'cover_focus',c.cover_focus,
  'module_count',q.module_count,'lesson_count',q.lesson_count,'duration_seconds',q.duration_seconds,'rating',app_private.course_rating(null,c.id))
 from public.courses c cross join lateral (
  select count(distinct m.id) module_count,count(l.id) lesson_count,coalesce(sum(l.duration_seconds),0) duration_seconds
  from public.modules m
  left join public.sections s on s.module_id=m.id and s.status='published'
  left join public.lessons l on l.section_id=s.id and l.status='published'
  where m.course_id=c.id and m.status='published'
 ) q where c.id=p_id
$$;
revoke execute on function app_private.plain_text(text,integer),app_private.portal_course(uuid),app_private.portal_preview(uuid),
 app_private.course_testimonials(uuid,uuid),app_private.unlock_plans(uuid,boolean,text,uuid[]),app_private.portal_card(uuid)
 from public,anon,authenticated,service_role;

-- Catálogo do visitante: busca literal no título e na descrição e validação de app_catalog_showcase, sem os filtros de andamento.
create function public.app_portal_catalog(p_query text default '',p_page integer default 1,p_sort text default 'recent') returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not app_private.portal_open() then perform app_private.fail('Portal indisponível.');end if;
 if p_query is null or length(p_query)>200 or p_page is null or p_page not between 1 and 100000
  or p_sort is null or p_sort not in ('recent','title','duration') then
  perform app_private.fail('Filtro de cursos inválido.');
 end if;
 return (with found as materialized (
   select c.id,c.title,c.created_at,app_private.portal_card(c.id) card from public.courses c
   where app_private.portal_course(c.id) and (p_query='' or strpos(lower(c.title),lower(p_query))>0 or strpos(lower(c.description),lower(p_query))>0)
  ), page_rows as (
   select card,row_number() over(order by case when p_sort='recent' then created_at end desc,
    case when p_sort='duration' then (card->>'duration_seconds')::bigint end desc,lower(title),id) as rank
   from found order by rank limit 20 offset (p_page-1)*20
  )
  select jsonb_build_object('title',b.portal_title,'subtitle',b.portal_subtitle,
   'items',coalesce((select jsonb_agg(card order by rank) from page_rows),'[]'::jsonb),
   'total',(select count(*) from found),'page',p_page,'page_size',20)
  from app_private.installation_brand b where b.singleton);
end $$;

-- Página pública do curso: PortalCard com descrição, regra e planos que liberam; currículo publicado sem conteúdo de aula.
create function public.app_portal_course(p_slug text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare c public.courses;
begin
 if not app_private.portal_open() then perform app_private.fail('Portal indisponível.');end if;
 select * into c from public.courses where slug=p_slug and app_private.portal_course(id);
 if not found then perform app_private.fail('Curso indisponível.');end if;
 return jsonb_build_object('course',app_private.portal_card(c.id)||jsonb_build_object('description',c.description,'access_mode',c.access_mode,
   'unlock_plans',app_private.unlock_plans(null,true,c.access_mode,c.plan_ids)),
  'modules',coalesce((select jsonb_agg(jsonb_build_object('slug',m.slug,'title',m.title,'sections',coalesce((
    select jsonb_agg(jsonb_build_object('title',s.title,'is_bonus',s.is_bonus,'is_default',s.is_default,'lessons',coalesce((
      select jsonb_agg(jsonb_build_object('id',l.id,'title',l.title,'duration_seconds',l.duration_seconds,'type',l.type,'preview',l.is_preview) order by l.order_index,l.id)
      from public.lessons l where l.section_id=s.id and l.status='published'),'[]'::jsonb)) order by s.order_index,s.id)
    from public.sections s where s.module_id=m.id and s.status='published'),'[]'::jsonb)) order by m.order_index,m.id)
   from public.modules m where m.course_id=c.id and m.status='published'),'[]'::jsonb),
  'testimonials',app_private.course_testimonials(null,c.id));
end $$;

-- Aula de prévia para o visitante. has_media segue a mesma regra de app_portal_media.
create function public.app_portal_lesson(p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not app_private.portal_open() then perform app_private.fail('Portal indisponível.');end if;
 if not app_private.portal_preview(p_id) then perform app_private.fail('Aula indisponível.');end if;
 return (select jsonb_build_object('lesson',jsonb_build_object('id',l.id,'title',l.title,'body',l.body,'type',l.type,'duration_seconds',l.duration_seconds,
   'has_media',l.type in ('video','audio') and (l.video_id is not null or l.storage_path is not null)
    and (l.storage_path is null or exists(select 1 from public.uploads where lesson_id=l.id and path=l.storage_path and state='ready'))),
  'course',jsonb_build_object('slug',c.slug,'title',c.title),'module',jsonb_build_object('slug',m.slug,'title',m.title))
  from public.lessons l join public.sections s on s.id=l.section_id join public.modules m on m.id=s.module_id join public.courses c on c.id=m.course_id
  where l.id=p_id);
end $$;

-- Cursos públicos, dos mais recentes, com as prévias na ordem do currículo.
create function public.app_portal_sitemap() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not app_private.portal_open() then perform app_private.fail('Portal indisponível.');end if;
 return jsonb_build_object('courses',coalesce((select jsonb_agg(jsonb_build_object('slug',c.slug,'previews',coalesce((
   select jsonb_agg(jsonb_build_object('module_slug',m.slug,'id',l.id) order by m.order_index,m.id,s.order_index,s.id,l.order_index,l.id)
   from public.modules m join public.sections s on s.module_id=m.id join public.lessons l on l.section_id=s.id
   where m.course_id=c.id and app_private.portal_preview(l.id)),'[]'::jsonb)) order by c.created_at desc,c.id)
  from public.courses c where app_private.portal_course(c.id)),'[]'::jsonb));
end $$;

revoke execute on function public.app_portal_catalog(text,integer,text),public.app_portal_course(text),public.app_portal_lesson(uuid),public.app_portal_sitemap()
 from public,anon,authenticated,service_role;
grant execute on function public.app_portal_catalog(text,integer,text),public.app_portal_course(text),public.app_portal_lesson(uuid),public.app_portal_sitemap()
 to anon,authenticated;
comment on function public.app_portal_catalog(text,integer,text) is 'anon-ok: catálogo do portal público, só cursos públicos e com o portal ligado';
comment on function public.app_portal_course(text) is 'anon-ok: página pública do curso, sem conteúdo de aula nem regras internas';
comment on function public.app_portal_lesson(uuid) is 'anon-ok: aula marcada como prévia de curso público, sem mídia nem dados de aluno';
comment on function public.app_portal_sitemap() is 'anon-ok: endereços públicos do portal para o sitemap';

-- Capa do curso público para a Edge portal: caminho no icarus-private só para o envio pronto da capa atual.
create function public.app_portal_cover(p_slug text,p_upload_id uuid) returns text language sql stable security definer set search_path='' as $$
 select c.cover_url from public.courses c join public.uploads u on u.course_id=c.id and u.path=c.cover_url and u.state='ready'
 where c.slug=p_slug and u.id=p_upload_id and app_private.portal_course(c.id)
$$;

-- Mídia da prévia para o visitante, no formato de app_media_access e com as regras de app_portal_lesson.
create function public.app_portal_media(p_lesson_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare path_out text;video text;begin
 if not app_private.portal_open() then perform app_private.fail('Portal indisponível.');end if;
 if not app_private.portal_preview(p_lesson_id) then perform app_private.fail('Aula indisponível.');end if;
 select l.storage_path,l.video_id into path_out,video from public.lessons l where l.id=p_lesson_id and l.type in ('video','audio')
  and (l.storage_path is null or exists(select 1 from public.uploads where lesson_id=l.id and path=l.storage_path and state='ready'));
 if path_out is null and video is null then perform app_private.fail('Arquivo não configurado ou upload pendente.');end if;
 return jsonb_build_object('storage_path',path_out,'video_id',video,'provider',case when video ~ '^[A-Za-z0-9_-]{11}$' then 'youtube' when video is not null then 'bunny' else 'supabase' end,
  'bucket','icarus-private','can_access',true);
end $$;

-- Limite da mídia de prévia sem conta: 30 por minuto por IP (a Edge manda o IPv6 já como bloco /64) e 600 por minuto na
-- instalação. Como em app_checkout_throttle, a chave é um UUID derivado, sem gravar o IP em texto.
create function public.app_portal_media_throttle(p_client_ip text) returns void language plpgsql security definer set search_path='' as $$
begin
 if nullif(trim(p_client_ip),'') is not null then perform app_private.throttle(md5('portal-media-ip:'||trim(p_client_ip))::uuid,'portal_media_ip',30);end if;
 perform app_private.throttle(md5('portal-media')::uuid,'portal_media',600);
end $$;

revoke execute on function public.app_portal_cover(text,uuid),public.app_portal_media(uuid),public.app_portal_media_throttle(text)
 from public,anon,authenticated,service_role;
grant execute on function public.app_portal_cover(text,uuid),public.app_portal_media(uuid),public.app_portal_media_throttle(text) to service_role;

notify pgrst, 'reload schema';

commit;
