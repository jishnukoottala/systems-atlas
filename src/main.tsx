import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import './styles.css';
import catalog from './generated/catalog.json';
import type { Catalog, PageData } from './content/types';
import { App } from './App';

const el = document.getElementById('root')!;
const dataEl = document.getElementById('__atlas');
const initial: PageData = dataEl ? JSON.parse(dataEl.textContent!) : { path: location.pathname };
const app = <StrictMode><App catalog={catalog as Catalog} initial={initial} /></StrictMode>;

// Pre-rendered pages hydrate; the dev server renders from scratch.
if (dataEl) hydrateRoot(el, app);
else createRoot(el).render(app);
