import type { Topic } from '../content/types';
import { BASE } from './router';

const cache = new Map<string, Promise<Topic>>();

export function seedTopic(t: Topic) { cache.set(t.slug, Promise.resolve(t)); }

export function loadTopic(slug: string): Promise<Topic> {
  if (!cache.has(slug)) {
    cache.set(slug, fetch(`${BASE}/data/topics/${slug}.json`).then((r) => {
      if (!r.ok) throw new Error(`Topic ${slug} is not available (${r.status}).`);
      return r.json();
    }));
  }
  return cache.get(slug)!;
}
