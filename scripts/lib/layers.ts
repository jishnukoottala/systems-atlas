// The three reading layers that group a topic's sections. The React app shows them in the
// lesson stepper; the export script tags each section with its layer.
export const LAYERS: { id: LayerId; label: string; question: string }[] = [
  { id: 'intuition', label: 'Intuition', question: 'What is this, and why should I care?' },
  { id: 'mechanism', label: 'Mechanism', question: 'How does it work, and what does it cost?' },
  { id: 'judgment', label: 'Principal judgment', question: 'How does it fail, and how do I decide?' },
];

const INTUITION = new Set(['Start here', 'Orientation', 'Production scenario', 'Mental model']);
const MECHANISM = new Set(['Foundations', 'Mechanism', 'Architecture', 'Trade-offs', 'Capacity planning']);

export type LayerId = 'intuition' | 'mechanism' | 'judgment';
export const layerOf = (title: string): LayerId => (INTUITION.has(title) ? 'intuition' : MECHANISM.has(title) ? 'mechanism' : 'judgment');
