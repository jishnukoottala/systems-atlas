import { useEffect, useState } from 'react';
import type { Catalog, PageData, Topic } from './content/types';
import { Shell } from './components/Shell';
import { CatalogPage } from './pages/CatalogPage';
import { TopicPage } from './pages/TopicPage';
import { SystemsPage, NotFound, TraceabilityPage } from './pages/OtherPages';
import { RouterProvider, match, useRouter } from './lib/router';
import { loadTopic, seedTopic } from './lib/data';

export function App({ catalog, initial }: { catalog: Catalog; initial: PageData }) {
  if (initial.topic) seedTopic(initial.topic);
  return (
    <RouterProvider initialPath={initial.path}>
      <Shell><Routes catalog={catalog} initial={initial} /></Shell>
    </RouterProvider>
  );
}

function Routes({ catalog, initial }: { catalog: Catalog; initial: PageData }) {
  const { path } = useRouter();
  const route = match(path);
  const slug = route.name === 'topic' ? route.slug : null;
  const [topic, setTopic] = useState<Topic | null>(initial.topic && initial.topic.slug === slug ? initial.topic : null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!slug || topic?.slug === slug) return;
    let live = true;
    setError('');
    loadTopic(slug).then((t) => live && setTopic(t), (e) => live && setError(String(e.message)));
    return () => { live = false; };
  }, [slug]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = route.name === 'topic' && topic ? `${topic.title} | Systems Atlas` : route.name === 'systems' ? 'System dissections | Systems Atlas' : route.name === 'traceability' ? 'Traceability | Systems Atlas' : 'Systems Atlas';
    document.title = t;
  }, [route.name, topic]);

  if (route.name === 'catalog') return <CatalogPage catalog={catalog} />;
  if (route.name === 'systems') return <SystemsPage catalog={catalog} />;
  if (route.name === 'traceability') return <TraceabilityPage catalog={catalog} />;
  if (route.name === 'topic') {
    if (error) return <NotFound message={error} />;
    if (!topic || topic.slug !== slug) return <div className="mx-auto max-w-3xl px-4 py-24 font-mono text-muted" role="status">Loading lesson…</div>;
    return <TopicPage key={topic.slug} topic={topic} catalog={catalog} />;
  }
  return <NotFound />;
}
