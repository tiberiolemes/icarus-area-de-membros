export const publicCoursePath = (courseSlug: string) => `/cursos/${encodeURIComponent(courseSlug)}`;
/** Endereço público da aula de prévia; o da área de membros é o mesmo com `/app` na frente. */
export function publicLessonPath(courseSlug: string, moduleSlug: string, lessonId: string) {
  return `${publicCoursePath(courseSlug)}/${encodeURIComponent(moduleSlug)}/~${encodeURIComponent(lessonId)}`;
}
export function courseLessonPath(courseSlug: string, moduleSlug: string, lessonId: string) {
  return "/app" + publicLessonPath(courseSlug, moduleSlug, lessonId);
}
