import type {Database} from './Database';

// The open databases, by their names, which the Jest mock forgets as each test
// starts.
export const databases = new Map<string, Database>();
