// System models as a document type of artifacts, made by Blueprint out of the pack. `make` is blueprintType from a
// checkout of Blueprint, handed in, and so is `kit`, what "artifacts/type" exports. build.js makes `assets`.
import { systemPack } from './pack.js';
import { fromText } from './graph.js';
import { layerOf } from './vocabulary.js';

export const systemsWith = (kit, make, { platforms, guide, view }) => make(kit, {
  name: 'systemmodel', label: 'System model', about: 'A system one can step into, in 3D and as a board: its parts, the types they exchange and the flows between them, checked and acted out.',
  icon: 'M12 3l8 4.5v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9', guide,
  packs: [systemPack(platforms)], use: ['@system-models/base'], views: [view], firstView: '3d',
});

/** A description as the content to create a document with. */
export function contentOf(text, platforms) {
  const { graph, uses, kinds } = fromText(text, { documents: platforms });
  return `<graph>\n<source>\n${JSON.stringify({ ...graph, vocabulary: ['@system-models/base', ...uses.map(layerOf)], kinds }).replace(/<\//g, '<\\/')}\n</source>\n</graph>`;
}
