// How the files of the app's routes directory become routes (routeFiles.js).

export type RouteFile = {key: string; forThisPlatform: boolean};

// A directory of routes: its files by their names without an extension, and
// its directories by their names.
export type Directory = {
  files: Map<string, RouteFile>;
  directories: Map<string, Directory>;
};

export function isGroup(segment: string): boolean;
export function catchAllParam(segment: string): string | null;
export function dynamicParam(segment: string): string | null;

export const NOT_FOUND: '+not-found';
export function isNotFound(name: string): boolean;

// The source files require.context takes.
export const SOURCE: RegExp;

export function directoryTree(keys: Iterable<string>): Directory;
