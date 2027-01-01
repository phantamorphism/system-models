// System models as an app for Cell: app.json at the top of the repository names this file. What makes it an app is
// artifacts/desktop. prepare.js builds what is imported here.
import { builtInTypes, serveDesktop } from 'artifacts/desktop';
import { systemModels } from 'system-models-artifact';
import chat from 'system-models-examples/chat';
import photos from 'system-models-examples/photos';
import { id } from '../../../app.json';

const app = serveDesktop({
  id, types: [systemModels, ...builtInTypes],
  async examples(artifacts) {
    for (const [name, d] of [['photo-sharing', photos], ['live-chat', chat]]) await artifacts.create({ name, type: 'systemmodel', title: d.name, content: `<model>\n<source>\n${d.text}\n</source>\n</model>`, access: { everyone: 'manage' } }).catch(e => { if (e.code !== 'exists') throw e; });
  },
});
export class Artifact extends app.Artifact {} // Cell finds the classes by these names
export class ArtifactIndex extends app.ArtifactIndex {}
export class Chat extends app.Chat {}
export class ChatDesk extends app.ChatDesk {}
export class Desk extends app.Desk {}
export default { fetch: app.fetch };
