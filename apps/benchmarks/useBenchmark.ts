import {useEffect, useRef, useState} from 'react';

// How the benchmarks' apps talk to run.mts: the app asks its server what to
// render, reports when it has shown it, then does what the server says, and
// reports when it is done. Times are the server's to take where it can, so
// that they cover the whole process.
export const SERVER = 'http://127.0.0.1:48090';

export type Scenario = {kind: string; count: number};

// What the app reports of its scrolling, if it scrolled.
export type Report = Record<string, number>;

// What the server has the app do once it has shown the scenario: scroll, which
// the app does, or resize, which the automation tool does, as long as it says.
type Action = {action: 'none' | 'scroll' | 'resize'; actionMs: number};

const post = (path: string, body: unknown) =>
  fetch(`${SERVER}/${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
  }).then(response => response.json());

// Resolves once what was committed has had time to reach the screen.
const nextFrames = () =>
  new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

const pause = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

// The scenario to render, once the server has said, and `scroll` to run when
// the server asks the app to scroll for so long.
export default function useBenchmark(scroll?: (ms: number) => Promise<Report>): Scenario | null {
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const start = useRef(0);
  const scrollRef = useRef(scroll);
  scrollRef.current = scroll;

  useEffect(() => {
    post('ready', {jsNow: Date.now()}).then(next => {
      start.current = Date.now();
      setScenario(next);
    });
  }, []);

  useEffect(() => {
    if (scenario == null) {
      return;
    }
    nextFrames().then(async () => {
      const {action, actionMs}: Action = await post('mounted', {
        mountMs: Date.now() - start.current,
      });
      let report: Report = {};
      if (action === 'scroll' && scrollRef.current != null) {
        report = await scrollRef.current(actionMs);
      } else if (action === 'resize') {
        await pause(actionMs);
      }
      await post('done', report);
    });
  }, [scenario]);

  return scenario;
}
