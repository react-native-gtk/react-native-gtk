// The route files of a directory, relative to the directory Jest runs in, by
// their paths in it, each with what loads it.
export function routeFiles(directory: string): Record<string, () => object>;
