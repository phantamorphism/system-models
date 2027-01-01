/** Another description that this one can name, by the name on its first line. */
export interface SystemDocument {
  text: string;
  /** How it read before, when it has changed too. */
  before?: string;
}
export type Documents = Iterable<string | SystemDocument>;

/** A line that can't be read, or that names something that isn't there. */
export interface Problem { line: number; message: string }
/** Not a mistake in the text, but something it says about the system that is worth a look. `at` names the part. */
export interface Notice { message: string; at: string | null }

export interface Field {
  name: string;
  type: string;
  /** Not built yet, and when it will be if the text says so. */
  planned?: string | true;
}
export interface SystemType {
  name: string;
  sort: 'entity' | 'message' | 'event';
  fields: Field[];
  /** What it means, in the text's own words. */
  about?: string;
  /** Not built yet, and when it will be if the text says so. Its fields have a `planned` of their own. */
  planned?: string | true;
  /** The group it is in. */
  group?: string;
  /** The library it came from, if it wasn't described here. */
  origin?: string;
  status?: Status;
}
export type Status = 'added' | 'removed' | 'changed';
export interface SystemPart {
  /** Unique in the model. Inside a system that stands in another it starts with the part it stands in, and `label` is what is shown. */
  name: string;
  label?: string;
  kind: string;
  parent: string | null;
  children: string[];
  state: string[];
  note: string | null;
  /** Where its code is, as the text says it: a path or an address. */
  file?: string;
  /** Not built yet, and when it will be if the text says so. */
  planned?: string | true;
  /** Goes away, and when. */
  until?: string;
  /** The part that it works like. Its lines stand for the way through that one. */
  like?: string;
  /** The lines of its contract that it doesn't simply keep, by name. */
  promise?: Map<string, { name: string; how: 'in part' | 'missing'; why: string | null }>;
  line: number;
  status?: Status;
}
export interface SystemLink {
  from: string;
  to: string;
  kind: 'message' | 'stream' | 'read';
  type: string;
  /** The flows it is part of. */
  flows: string[];
  status?: Status;
}
export interface SystemFlow {
  name: string;
  label?: string;
  planned?: string | true;
  until?: string;
  every?: number;
  when?: { node: string; type: string; nth: number; after?: number };
}
/** What a description says. Read it, don't change it. The object holds more than is typed here, and that part may change. */
export interface SystemModel {
  name: string;
  kind: 'system' | 'library';
  about: string;
  /** The steps of its plan, in order. */
  steps: string[];
  /** The groups that this text puts its types in, in order. */
  groups: string[];
  roots: string[];
  nodes: Map<string, SystemPart>;
  types: Map<string, SystemType>;
  links: SystemLink[];
  flows: SystemFlow[];
  /** Every document it is built on, directly or not. */
  deps: Map<string, 'system' | 'library'>;
  /** The design that it carries out, and for each part of that: what does it here, and what was lost. */
  design: null | { name: string; model: SystemModel; parts: Map<string, {
    name: string; by: string[];
    /** `inside`: its parts are done one by one. `partly`: some of them. `around`: only what holds it is done by something. `notyet`: planned in the design itself. */
    how: 'done' | 'later' | 'inside' | 'partly' | 'around' | 'missing' | 'notyet' | 'outside';
    lost: string[]; other: string[]; gets: string[]; sends: string[];
  }> };
  /** The documents that it carries a copy of, each with its text. */
  carried: Map<string, { name: string; kind: 'system' | 'library'; text: string; line: number }>;
  shapes: Map<string, { name: string }>;
  icons: Map<string, { name: string }>;
  looks: Map<string, { name: string }>;
  errors: { line: number; msg: string }[];
  notices: { msg: string; at: string | null }[];
}
export interface SystemChange {
  s: Status;
  /** What it is about, and what happened to it, in words. */
  text: string;
  sub: string;
  node?: string;
  type?: string;
  flow?: string;
  /** About a group of types, by its name. */
  group?: string;
  /** About the steps of the plan. */
  plan?: boolean;
  /** A document that it carries a copy of. */
  doc?: string;
  link?: { from: string; to: string };
}
/** The new model, with what was removed kept in it and marked. */
export interface ComparedModel extends SystemModel { changes: SystemChange[] }

export interface ReadOptions {
  /** The libraries and systems the text may name. */
  documents?: Documents;
}
/** Never throws on a description that is wrong or half written: see `errors`. */
export function parse(text: string, options?: ReadOptions): SystemModel;
export function compare(before: string, after: string, options?: ReadOptions): ComparedModel;
/** The checks alone, as plain data. */
export function check(text: string, options?: ReadOptions): { name: string; kind: 'system' | 'library'; problems: Problem[]; notices: Notice[] };
export function nameOf(text: string): { kind: 'system' | 'library'; name: string };

export interface IconMark { fill?: string; line?: string; width?: number; even?: boolean; d: string }
/** Turns an SVG file into marks for an `icon` block. Only shapes come through. */
export function readSvg(text: string): { marks: IconMark[]; lost?: boolean; error?: undefined } | { error: string; marks?: undefined; lost?: undefined };
export function iconText(name: string, marks: IconMark[], from?: string): string;
/** Whether a word already means something, so that a new shape can't be called that. */
export function isTaken(word: string): boolean;
