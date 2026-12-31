import type { DocType } from 'artifacts/type';

/**
 * System models as a type of artifact. Hand it to the server beside the types that come with artifacts:
 *   serveArtifacts({ types: [...builtInTypes, systemModels] })
 */
export const systemModels: DocType;
