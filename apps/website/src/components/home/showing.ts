// For the home page's looping animations, which run only while some of them
// shows.

export const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

// Returns a function that resolves once some of the element shows, at once
// if it already does.
export function whileShowing(element: Element): () => Promise<void> {
  let showing = false;
  let resume: (() => void) | null = null;
  new IntersectionObserver(([entry]) => {
    showing = entry.isIntersecting;
    if (showing && resume != null) {
      resume();
      resume = null;
    }
  }).observe(element);
  return () => (showing ? Promise.resolve() : new Promise<void>(resolve => (resume = resolve)));
}
