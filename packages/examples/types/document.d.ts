export interface ExampleDocument {
  id: string;
  /** The name on its first line. */
  name: string;
  kind: 'system' | 'library';
  /** The kind of part that stands for it in a list. */
  form: string;
  text: string;
  /** How it read before, when it shows a change. */
  before?: string;
}
declare const document: ExampleDocument;
export default document;
/** What it is built on. Hand these over with it. */
export const documents: ExampleDocument[];
