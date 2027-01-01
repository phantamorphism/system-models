// System models on Blueprint as an app for Cell: app.json in packages/blueprint names this file. What makes it an app is
// artifacts/desktop. prepare.js gets what is imported here, Blueprint from a folder on this computer.
import { builtInTypes, serveDesktop } from 'artifacts/desktop';
import * as kit from 'artifacts/type';
import { blueprintType } from 'blueprint-artifact/type';
import chat from 'system-models-examples/chat';
import photos from 'system-models-examples/photos';
import replicas from 'system-models-examples/replicas';
import tickets from 'system-models-examples/tickets';
import { id } from '../app.json';
import { contentOf, systemModels } from '../dist/core.js';

const app = serveDesktop({
  id, types: [systemModels(kit, blueprintType), ...builtInTypes],
  async examples(artifacts) {
    for (const [name, d] of [['photo-sharing', photos], ['ticket-sales', tickets], ['shop', replicas], ['live-chat', chat]]) await artifacts.create({ name, type: 'systemmodel', title: d.name, content: contentOf(d.text), access: { everyone: 'manage' } }).catch(e => { if (e.code !== 'exists') throw e; });
  },
});
export class Artifact extends app.Artifact {} // Cell finds the classes by these names
export class ArtifactIndex extends app.ArtifactIndex {}
export class Chat extends app.Chat {}
export class ChatDesk extends app.ChatDesk {}
export class Desk extends app.Desk {}
export default { fetch: app.fetch };
