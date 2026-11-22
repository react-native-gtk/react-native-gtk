import type {DialogOptions, Directories, Entry, FileInfo, Spec} from '../src/NativeFileSystem';

// A file system in memory, with the native module's API and GIO's errors: what
// is at each path, a file's bytes or a directory, by its path as its file://
// URI has it.
type FileNode = {bytes: Uint8Array; modified: number};
type Node = FileNode | 'directory';

const DIRECTORIES: Directories = {
  documentDirectory: 'file:///app/data/',
  cacheDirectory: 'file:///app/cache/',
};

// Node's, which React Native's types don't declare.
declare const TextEncoder: {new (): {encode(text: string): Uint8Array}};
declare const TextDecoder: {
  new (label: string, options: {fatal: boolean}): {decode(bytes: Uint8Array): string};
};

let nodes = new Map<string, Node>();
// What the next file dialogs answer, in order.
let answers: (string[] | null)[] = [];

function pathOf(uri: string): string {
  if (!uri.startsWith('file://')) {
    throw new Error(`Not a file:// URI: ${uri}`);
  }
  return uri.slice('file://'.length).replace(/\/+$/, '') || '/';
}

const parentOf = (path: string) => path.slice(0, path.lastIndexOf('/')) || '/';
const shown = (path: string) => decodeURIComponent(path);
const isDirectory = (path: string) => path === '/' || nodes.get(path) === 'directory';

function makeDirectories(path: string) {
  for (let directory = path; directory !== '/'; directory = parentOf(directory)) {
    nodes.set(directory, 'directory');
  }
}

// Each test starts as a new app does: with its directories, empty, and no
// answers for file dialogs.
export function reset() {
  nodes = new Map();
  makeDirectories(pathOf(DIRECTORIES.documentDirectory));
  makeDirectories(pathOf(DIRECTORIES.cacheDirectory));
  answers = [];
}
reset();

// Answers the next file dialog the app opens, as the user would: with the
// files, or directories, they pick, as file:// URIs or Files and
// Directories, or null for cancelling it. A dialog the test didn't answer
// fails.
export function chooseFiles(files: readonly (string | {readonly uri: string})[] | null) {
  answers.push(files?.map(file => (typeof file === 'string' ? file : file.uri)) ?? null);
}

async function answer(): Promise<string[] | null> {
  if (answers.length === 0) {
    throw new Error('A file dialog opened that the test had no answer for: call chooseFiles first');
  }
  return answers.shift() ?? null;
}

function fileAt(path: string, action = 'opening file'): FileNode {
  const node = nodes.get(path);
  if (node == null) {
    throw new Error(`Error ${action} ${shown(path)}: No such file or directory`);
  }
  if (node === 'directory') {
    throw new Error(`Error ${action} ${shown(path)}: Is a directory`);
  }
  return node;
}

function write(path: string, bytes: Uint8Array, append: boolean) {
  if (!isDirectory(parentOf(path))) {
    throw new Error(`Error opening file ${shown(path)}: No such file or directory`);
  }
  const existing = nodes.get(path);
  if (existing === 'directory') {
    throw new Error(`Error opening file ${shown(path)}: Is a directory`);
  }
  const start = append && existing != null ? existing.bytes : new Uint8Array();
  const written = new Uint8Array(start.length + bytes.length);
  written.set(start);
  written.set(bytes, start.length);
  nodes.set(path, {bytes: written, modified: Date.now()});
}

function relocate(from: string, to: string, overwrite: boolean, move: boolean) {
  const source = fileAt(pathOf(from));
  const target = pathOf(to);
  if (nodes.has(target) && !overwrite) {
    throw new Error('Target file exists');
  }
  write(target, source.bytes, false);
  if (move) {
    nodes.delete(pathOf(from));
  }
}

// Its type, from its name, as the desktop's MIME database guesses it for the
// types apps use most.
const TYPES: Record<string, string> = {
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  html: 'text/html',
  json: 'application/json',
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  svg: 'image/svg+xml',
};

export default {
  getConstants: () => DIRECTORIES,
  directoryExists: uri => isDirectory(pathOf(uri)),
  fileExists: uri => {
    const node = nodes.get(pathOf(uri));
    return node != null && node !== 'directory';
  },
  createDirectory(uri, intermediates) {
    const path = pathOf(uri);
    if (nodes.has(path) || path === '/') {
      throw new Error(`Error creating directory ${shown(path)}: File exists`);
    }
    if (intermediates) {
      makeDirectories(path);
    } else if (isDirectory(parentOf(path))) {
      nodes.set(path, 'directory');
    } else {
      throw new Error(`Error creating directory ${shown(path)}: No such file or directory`);
    }
  },
  info(uri): FileInfo | null {
    const path = pathOf(uri);
    const node = nodes.get(path);
    if (node == null || node === 'directory') {
      return null;
    }
    const extension = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
    return {
      size: node.bytes.length,
      type: TYPES[extension] ?? 'application/octet-stream',
      modified: node.modified,
    };
  },
  list(uri): Entry[] {
    const path = pathOf(uri);
    if (!isDirectory(path)) {
      throw new Error(
        `Error opening directory ${shown(path)}: ${nodes.has(path) ? 'Not a directory' : 'No such file or directory'}`,
      );
    }
    const prefix = path === '/' ? '/' : `${path}/`;
    return [...nodes]
      .filter(([other]) => other.startsWith(prefix) && !other.slice(prefix.length).includes('/'))
      .map(([other, node]) => ({uri: `file://${other}`, directory: node === 'directory'}))
      .sort((a, b) => a.uri.localeCompare(b.uri));
  },
  remove(uri) {
    const path = pathOf(uri);
    if (!nodes.has(path)) {
      throw new Error(`Error removing file ${shown(path)}: No such file or directory`);
    }
    for (const other of [...nodes.keys()]) {
      if (other === path || other.startsWith(`${path}/`)) {
        nodes.delete(other);
      }
    }
  },
  async readText(uri) {
    const {bytes} = fileAt(pathOf(uri));
    try {
      return new TextDecoder('utf-8', {fatal: true}).decode(bytes);
    } catch {
      throw new Error('Not UTF-8 text');
    }
  },
  async readBytes(uri) {
    return fileAt(pathOf(uri)).bytes.slice().buffer;
  },
  async writeText(uri, text, append) {
    write(pathOf(uri), new TextEncoder().encode(text), append);
  },
  async writeBytes(uri, bytes, append) {
    write(pathOf(uri), (bytes as Uint8Array).slice(), append);
  },
  async copy(from, to, overwrite) {
    relocate(from, to, overwrite, false);
  },
  async move(from, to, overwrite) {
    relocate(from, to, overwrite, true);
  },
  async open(_options: DialogOptions, _directory, multiple) {
    const uris = await answer();
    return uris == null || multiple ? uris : uris.slice(0, 1);
  },
  async save(_options: DialogOptions, _name) {
    return (await answer())?.[0] ?? null;
  },
} as Spec;
