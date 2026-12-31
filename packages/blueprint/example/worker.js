// A server for artifacts that knows System models, made by Blueprint, beside its own types.
import { chat } from 'artifacts/chat';
import * as kit from 'artifacts/type';
import { builtInTypes, serveArtifacts } from 'artifacts/worker';
import { blueprintType } from 'blueprint-artifact/type';
import { systemModels } from '../dist/core.js';

const documents = serveArtifacts({ types: [systemModels(kit, blueprintType), ...builtInTypes], chat: chat() });
export class Artifact extends documents.Artifact {} // the documents have to know the types too
export class ArtifactIndex extends documents.ArtifactIndex {}
export default { fetch: (request, env) => documents.fetch(request, env) };
