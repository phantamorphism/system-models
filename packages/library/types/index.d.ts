import type { Documents, Notice, Problem, SystemModel } from './parse.js';
export * from './parse.js';

/** Where the reader is. Give one of them, or `at` with a `node` inside it. An empty place is the top. */
export interface Place {
  /** Inside this part. */
  at?: string | null;
  /** Following this flow. */
  flow?: string | null;
  /** With `flow`: only this step of it, counted from 1. It runs again and again until the reader goes on. */
  line?: number | null;
  /** With this part picked, on the level where it stands. */
  node?: string | null;
  /** With this type picked. */
  type?: string | null;
  /** In the data model: a card for each entity with its fields, and a line from each field that names another. Goes with `type`. */
  data?: boolean;
  /** One part of the design that the system carries out, beside what does it here. */
  does?: string | null;
  /** With everything lit that this part reaches, along every line there is and over all levels. It stays lit while the reader steps in and out. */
  from?: string | null;
  /** The same for everything that reaches this part. */
  to?: string | null;
}
/** What is sent, streamed or read, and in code what depends on something or keeps its interface. */
export type LineKind = 'message' | 'stream' | 'read' | 'uses' | 'keeps';
/** Where the code of a part is: a path or an address, and the address it comes to if that is known. */
export interface CodePlace { part: string; file: string; line: number | null; url: string | null }
export interface MountState {
  at: string | null;
  flow: string | null;
  /** The step of the flow that is shown by itself, counted from 1. */
  line: number | null;
  node: string | null;
  type: string | null;
  /** Whether the data model is open. */
  data: boolean;
  /** The part of the design that is shown. */
  does: string | null;
  /** The part whose lines are followed on, to what it reaches. */
  from: string | null;
  /** The part whose lines are followed back, to what reaches it. */
  to: string | null;
  /** The kinds of lines that aren't drawn. */
  hide: LineKind[];
  comparing: boolean;
  playing: boolean;
  /** Whether anything that is acted out is marked as not built yet: a part, a flow, or a type that something carries. */
  planned: boolean;
  /** Whether only what is built is acted out. */
  onlyBuilt: boolean;
  /** The points of its plan that one can choose from: `Today`, each step by its name, and `Later` if something names no step. Empty when the text has neither `steps` nor `until`. */
  steps: string[];
  /** The point that is shown, as its place in `steps`. `null` is the whole plan at once. */
  step: number | null;
  /** Whether anything isn't there at that point, so that there is something to leave out. */
  rest: boolean;
  /** Whether what isn't there at that point is left out of the drawing. */
  hideRest: boolean;
  /** Whether there is anything to compare: in this text, or in a document it is built on. */
  differs: boolean;
  problems: Problem[];
  notices: Notice[];
}
/** What can be set at any time. */
export interface MountChanges {
  text?: string;
  /** How the text read before. With it, the reader can see what changed. `null` takes it away. */
  before?: string | null;
  /** The libraries and systems the text may name. */
  documents?: Documents;
  /** Shows the change rather than the system as it is now. */
  comparing?: boolean;
  playing?: boolean;
  /** Leaves these kinds of lines out of the drawing, with what moves along them. The parts stay where they are. An empty list draws them all. */
  hide?: LineKind[];
  /** Leaves what is `planned` out of what is acted out. It is still drawn, faintly. The same as `step: 0`. */
  onlyBuilt?: boolean;
  /** Shows the system as it is at one point of its plan: 0 is today, 1 after the first step, or the name of a step. What isn't there then is drawn faintly, or as an outline once it is gone. `null` shows the whole plan at once. */
  step?: number | string | null;
  /** Leaves what isn't there at that point out of the drawing. */
  hideRest?: boolean;
  /** `auto` follows the reader's system. */
  theme?: 'auto' | 'light' | 'dark';
  place?: Place;
  /** After anything the reader or the host does: moving, picking, pausing, a new text. */
  onChange?: ((state: MountState) => void) | null;
  /** After each reading of the text, with an empty list when all is well. */
  onProblems?: ((problems: Problem[]) => void) | null;
  /** When the reader wants another document. Without it, documents are named but can't be opened. */
  onOpen?: ((name: string) => void) | null;
  /** When the reader wants to see where the code of a part is. Without it, an address opens in a new tab and a path can be copied. */
  onFile?: ((place: CodePlace) => void) | null;
}
export interface MountOptions extends MountChanges {
  text: string;
  /** The details beside the drawing: `true` puts them in the same element, an element puts them there, `false` leaves them out. Default `true`. */
  panel?: boolean | Element;
  /** Buttons for Pause, What changed and, where something is planned, Only what is built or a list of the steps of the plan, in the drawing. `play` leaves out What changed, for a host that sets `comparing` itself. Default `true`. */
  controls?: boolean | 'play';
  /** Keys, while the focus is inside: `/` finds something, the arrows go from part to part, Enter steps inside, Backspace comes out, Escape goes one step back, space pauses, and `+`, `-` and `f` zoom and fit. Default `true`. A host with a page of its own can leave it out and hand keys to `press`. */
  keys?: boolean;
  /** Who gets the mouse wheel and a one-finger drag up or down: the page until someone clicks into the drawing, or always the drawing. Default `page`. */
  scroll?: 'page' | 'drawing';
}
export interface MountedModel {
  /** Changes any of these while it runs. The reader stays on their level, with the zoom they chose, as long as that level is still there. */
  update(changes: MountChanges): void;
  /** One step back: what is picked, then the flow, then the level. `false` at the top. */
  up(): boolean;
  /** Fits the level into the space there is. */
  fit(): void;
  /** Opens the box that finds a part, a type or a flow, as the button Find does. */
  find(): void;
  /** Hands it a key that was pressed somewhere else on the page. Says whether it did something, so that the host can stop there. */
  press(event: KeyboardEvent): boolean;
  /** Lights up parts for a moment, by name, such as what somebody else has just changed. In the data model it takes the names of entities. A part that is out of sight lights up whatever holds it. `color` is any CSS colour. */
  light(names: Iterable<string>, color?: string): void;
  /** Takes everything away again. The element is left as it was. */
  destroy(): void;
  readonly state: MountState;
  /** The text as it was last read. */
  readonly model: SystemModel;
}
/** Draws a description inside an element. The element decides the size: without a height it is 340 pixels high. */
export function mount(element: Element, options: MountOptions): MountedModel;

/** One kind of part, as an `<svg>`. Needs `defs` in an `<svg>` of the page, and drawing.css. */
export function picture(kind: string): string;
/** The shapes, icons and looks that a description defines itself. */
export function pictures(model: SystemModel): { name: string; svg: string }[];
export const defs: string;
