// Used only at build time by scripts/prerender.mjs to turn each route into static HTML.
import { renderToString } from 'react-dom/server';
import catalog from './generated/catalog.json';
import type { Catalog, PageData } from './content/types';
import { App } from './App';

export function render(initial: PageData) {
  return renderToString(<App catalog={catalog as Catalog} initial={initial} />);
}
export { catalog };
