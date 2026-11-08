// Runs the processes the tests need, and ends the run when one fails.

import childProcess from 'node:child_process';

type HostResult = {
  error?: Error;
  status?: number | null;
  signal?: NodeJS.Signals | null;
  log: string;
};

// Runs an app's executable to its end, or kills it after `timeoutMs`.
// Resolves to its exit status or signal, or the error that kept it from
// running, and its output. `onLog` gets the output so far as it grows.
export function runApp(
  executable: string,
  args: string[],
  env: Record<string, string>,
  timeoutMs: number,
  onLog?: (log: string, child: childProcess.ChildProcess) => void,
): Promise<HostResult> {
  return new Promise(resolve => {
    const child = childProcess.spawn(executable, args, {env});
    let log = '';
    const append = (data: Buffer) => {
      log += data;
      onLog?.(log, child);
    };
    child.stdout.on('data', append);
    child.stderr.on('data', append);
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    let settled = false;
    const settle = (result: Omit<HostResult, 'log'>) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({...result, log});
      }
    };
    child.on('error', error => settle({error}));
    child.on('close', (status, signal) => settle({status, signal}));
  });
}

export function run(command: string, args: string[], options: childProcess.SpawnSyncOptions) {
  const result = childProcess.spawnSync(command, args, options);
  if (result.status !== 0) {
    fail(`${command} ${args.join(' ')} failed`);
  }
}

export function fail(message: string): never {
  console.error(`error: ${message}`);
  process.exit(1);
}
