// Every interactive visual a lesson can embed with `:::viz <name> | Title | Text alternative`.
// Add a visual here, then document its parameters in docs/modernization/AUTHORING.md.
// scripts/export-content.ts fails the build when content.md names a visual missing from VIZ_NAMES.
import type { ComponentType } from 'react';
import QueueLab from './queue-lab/QueueLab';
import RequestJourney from './request-journey/RequestJourney';

export interface VizStep { label: string; set: Record<string, string>; caption: string }
export interface VizProps { title: string; desc: string; params: Record<string, string>; steps?: VizStep[] }

export const registry: Record<string, ComponentType<VizProps>> = {
  'queue-lab': QueueLab,
  'request-journey': RequestJourney,
};
