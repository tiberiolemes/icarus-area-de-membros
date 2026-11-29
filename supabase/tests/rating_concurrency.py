"""Two tabs of the same member rate the same lesson at once: one rating row and one ranking event.

Run by hand against a local Supabase database with migrations through 202611290002:
ICARUS_DB_CONTAINER=<container> python3 supabase/tests/rating_concurrency.py
Fixtures are synthetic and removed at the end of each race.
"""
import os
from pathlib import Path
import time
from uuid import uuid4

from certificate_profile_lock_concurrency import Session, command, sql, wait_for


def local_psql():
    container = os.environ.get("ICARUS_DB_CONTAINER")
    if not container:
        raise SystemExit("Set ICARUS_DB_CONTAINER to the local database container")
    endpoint = os.environ.get("DOCKER_HOST") or command(
        ["docker", "context", "inspect", "--format", "{{.Endpoints.docker.Host}}"])
    if not endpoint.startswith("unix://") or not Path(endpoint[7:]).is_socket():
        raise SystemExit("A local Docker socket is required")
    return ["docker", "--host", endpoint, "exec", "-i", container, "psql", "-XqAt", "-U", "postgres",
            "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose"]


def second_of_minute(psql):
    return float(sql(psql, "select extract(second from clock_timestamp())"))


def run_race(psql, rollback=False, boundary=False):
    member, tab_a, tab_b, course, module, section, lesson = [uuid4() for _ in range(7)]
    sql(psql, f"""
      begin;
      insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
      values ('{member}','{member}@example.test',now(),'{{"icarus_server_created":true}}','{{"full_name":"Aluno de teste"}}');
      set constraints all immediate;
      insert into auth.sessions(id,user_id,created_at,updated_at,aal) values
        ('{tab_a}','{member}',now(),now(),'aal2'), ('{tab_b}','{member}',now(),now(),'aal2');
      insert into public.app_sessions(id,user_id,expires_at) values
        ('{tab_a}','{member}',now()+interval '5 minutes'), ('{tab_b}','{member}',now()+interval '5 minutes');
      insert into public.courses(id,slug,title,status,access_mode) values ('{course}','race-{course}','Curso teste','published','members');
      insert into public.modules(id,course_id,slug,title,status) values ('{module}','{course}','modulo','Módulo','published');
      insert into public.sections(id,module_id,title,status) values ('{section}','{module}','Seção','published');
      insert into public.lessons(id,section_id,slug,title,status,type) values ('{lesson}','{section}','aula','Aula','published','text');
      insert into public.lesson_progress(user_id,lesson_id,completed_at) values ('{member}','{lesson}',now());
      commit;
    """)
    try:
        # The per-minute limit already queues two calls in the same minute; across a minute
        # boundary the second call passes it and waits on the rating insert itself.
        now = second_of_minute(psql)
        if boundary:
            time.sleep((58 - now) % 60)
        elif now > 55:
            time.sleep(61 - now)
        with Session(psql, member, tab_a) as first:
            first.start(f"select public.app_rate('lesson','{lesson}',4)")
            assert first.result()["first"] is True
            if boundary:
                time.sleep((60.3 - second_of_minute(psql)) % 60)
            with Session(psql, member, tab_b) as second:
                second.start(f"select public.app_rate('lesson','{lesson}',5)")
                wait_for(psql, second, first)
                first.finish("rollback" if rollback else "commit")
                assert second.result()["first"] is rollback
                second.finish()
        state = sql(psql, f"""
          select (select count(*) from public.ratings where user_id='{member}' and lesson_id='{lesson}')||','||
            (select count(*) from app_private.ranking_events where kind='rating_lesson'
              and recipient_id='{member}' and actor_id='{member}' and source_id='{lesson}')||','||
            (select stars from public.ratings where user_id='{member}' and lesson_id='{lesson}')||','||
            (select count(distinct window_start) from public.rate_limits where actor_id='{member}' and bucket='rating');
        """)
        assert state == f"1,1,5,{2 if boundary else 1}", state
    finally:
        sql(psql, f"""
          begin;
          delete from public.ratings where user_id='{member}';
          delete from public.lesson_progress where user_id='{member}';
          delete from public.lessons where id='{lesson}';
          delete from public.sections where id='{section}';
          delete from public.modules where id='{module}';
          delete from public.courses where id='{course}';
          delete from public.rate_limits where actor_id='{member}';
          delete from public.app_sessions where user_id='{member}';
          delete from auth.sessions where user_id='{member}';
          delete from public.profiles where id='{member}';
          delete from auth.users where id='{member}';
          commit;
        """)
        assert sql(psql, f"""
          select not exists(select from auth.users where id='{member}')
            and not exists(select from public.courses where id='{course}')
            and not exists(select from app_private.ranking_events where recipient_id='{member}');
        """) == "t"


def main():
    psql = local_psql()
    for rollback, boundary in ((False, False), (True, False), (False, True)):
        run_race(psql, rollback, boundary)
        print(f"rollback={rollback} boundary={boundary}: second tab waited; one rating, one ranking event; cleaned")


if __name__ == "__main__":
    main()
