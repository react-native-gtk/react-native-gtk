import type {RouterStore} from './store';

// The app's windows, as the router sees them: each one's store, the most
// recently active first. The current store, which the router module's own
// `router` and the URLs the app is opened with go to, is the active window's.
const stores: RouterStore[] = [];
// What waits for a window, as the router may act before any RouterRoot
// mounts, or while the app has none open.
let waiting: ((store: RouterStore) => void)[] = [];
// The root tag of the window that starts at the URL the app launched with:
// the first to show the routes, usually the one it launched with.
let launchUrlWindow: number | null = null;

export function addStore(store: RouterStore) {
  stores.push(store);
  const actions = waiting;
  waiting = [];
  actions.forEach(action => action(store));
}

export function activateStore(store: RouterStore) {
  const index = stores.indexOf(store);
  if (index > 0) {
    stores.splice(index, 1);
    stores.unshift(store);
  }
}

export function removeStore(store: RouterStore) {
  const index = stores.indexOf(store);
  if (index >= 0) {
    stores.splice(index, 1);
  }
}

export const currentStore = (): RouterStore | undefined => stores[0];

// Runs `action` with the current store, once there is one.
export function withCurrentStore(action: (store: RouterStore) => void) {
  const store = currentStore();
  if (store != null) {
    action(store);
  } else {
    waiting.push(action);
  }
}

// Whether the window of `rootTag` starts at the URL the app launched with,
// which the first window to ask takes.
export function takesLaunchUrl(rootTag: number): boolean {
  launchUrlWindow ??= rootTag;
  return launchUrlWindow === rootTag;
}
