import { getCollection, type CollectionEntry } from 'astro:content';
import { LEARN_TRACK_IDS, type TrackId } from '../data/learnCurriculum';

export type Lesson = CollectionEntry<'learn'>;
export type Post = CollectionEntry<'blog'>;
export type Project = CollectionEntry<'projects'>;
export type Lab = CollectionEntry<'labs'>;

/** `databases/01-indexes` becomes `indexes`: the number only sorts files on disk. */
const slugOf = (id: string) => id.split('/').at(-1)!.replace(/^\d+-/, '');
const byOrder = (a: { data: { order: number } }, b: { data: { order: number } }) => a.data.order - b.data.order;

export const lessonSlug = (lesson: Lesson) => slugOf(lesson.id);
export const labSlug = (lab: Lab) => slugOf(lab.id);

export const trackHref = (track: TrackId) => `/learn/${track}/`;
export const lessonHref = (lesson: Lesson) => `/learn/${lesson.data.track}/${lessonSlug(lesson)}/`;
export const postHref = (post: Post) => `/blog/${post.id}/`;
export const projectHref = (project: Project) => `/projects/${project.id}/`;
export const labHref = (lab: Lab) => `/labs/${lab.data.category}/${labSlug(lab)}/`;

export async function getPosts(): Promise<Post[]> {
  const posts = await getCollection('blog', ({ data }) => !data.draft);
  return posts.sort((a, b) => b.data.pubDate.getTime() - a.data.pubDate.getTime());
}

export async function getProjects(): Promise<Project[]> {
  return (await getCollection('projects')).sort(byOrder);
}

export async function getLabs(): Promise<Lab[]> {
  return (await getCollection('labs')).sort(byOrder);
}

/** Lessons in reading order: by track, then by position in the track. */
export async function getLessons(): Promise<Lesson[]> {
  const lessons = await getCollection('learn', ({ data }) => !data.draft);
  const ids = new Set(lessons.map((l) => l.data.id));
  if (ids.size !== lessons.length) throw new Error('Two lessons share the same id');
  for (const lesson of lessons) {
    const missing = lesson.data.prerequisites.find((id) => !ids.has(id));
    if (missing) throw new Error(`${lesson.id} lists an unknown prerequisite: ${missing}`);
  }
  const rank = (l: Lesson) => LEARN_TRACK_IDS.indexOf(l.data.track) * 1000 + l.data.order;
  return lessons.sort((a, b) => rank(a) - rank(b));
}

/** Minutes to read, at 220 words a minute, with code counted at half weight. */
export function readingMinutes(body = ''): number {
  const words = (text: string) => text.split(/\s+/).filter(Boolean).length;
  const prose = body.replace(/```[\s\S]*?```/g, ' ');
  return Math.max(1, Math.round((words(prose) + words(body)) / 2 / 220));
}

export const formatDate = (date: Date) =>
  date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** JSON that is safe inside a script element. */
export const jsonForScript = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');
