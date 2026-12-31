// A server for artifacts that knows system models beside its own types, with the chat in its viewer. The type is the one in types.
import { chat } from 'artifacts/chat';
import { builtInTypes, serveArtifacts } from 'artifacts/worker';
import { systemModels } from 'system-models-artifact';

const documents = serveArtifacts({ types: [systemModels, ...builtInTypes], chat: chat() });
export class Artifact extends documents.Artifact {} // the documents have to know the types too
export class ArtifactIndex extends documents.ArtifactIndex {}
export default { fetch: (request, env) => documents.fetch(request, env) };
