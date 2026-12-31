// A server for artifacts that knows system models beside its own types. This is all it takes to add the type.
import { builtInTypes, serveArtifacts } from 'artifacts/worker';
import { systemModels } from 'system-models-artifact';

const documents = serveArtifacts({ types: [systemModels, ...builtInTypes] });
export class Artifact extends documents.Artifact {} // the documents have to know the types too
export class ArtifactIndex extends documents.ArtifactIndex {}
export default { fetch: (request, env) => documents.fetch(request, env) };
