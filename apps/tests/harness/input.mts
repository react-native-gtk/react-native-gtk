// Real input, as a scenario's `input` lists it: the commands the tests'
// Weston module (weston-input/) turns into a person's mouse, keyboard and
// finger, the helpers that make them, and what sends them.

import net from 'node:net';

// Linux's codes for what scenarios press (linux/input-event-codes.h).
const BUTTON_LEFT = 0x110;
export const BUTTON_RIGHT = 0x111;
export const KEY_CODES: Record<string, number> = {
  Escape: 1,
  Backspace: 14,
  Tab: 15,
  Return: 28,
  Control: 29,
  Shift: 42,
  Space: 57,
  Up: 103,
  Page_Up: 104,
  Left: 105,
  Right: 106,
  Down: 108,
  F10: 68,
  // KEY_COMPOSE, which the keymap makes Menu.
  Menu: 127,
  Page_Down: 109,
  ...Object.fromEntries(
    [
      ['1234567890', 2],
      ['qwertyuiop', 16],
      ['asdfghjkl', 30],
      ['zxcvbnm', 44],
    ].flatMap(([row, first]) =>
      [...(row as string)].map((key, index) => [key, (first as number) + index]),
    ),
  ),
};

// Moves the pointer to a point and clicks there.
export const click = (x: number, y: number) => [
  `move ${x} ${y}`,
  `button ${BUTTON_LEFT} 1`,
  `button ${BUTTON_LEFT} 0`,
];

// Presses at one point, moves in `steps` to another, and releases.
export const drag = (from: [number, number], to: [number, number], steps = 5): string[] => [
  `move ${from[0]} ${from[1]}`,
  `button ${BUTTON_LEFT} 1`,
  ...Array.from(
    {length: steps},
    (_, step) =>
      `move ${from[0] + ((to[0] - from[0]) * (step + 1)) / steps} ` +
      `${from[1] + ((to[1] - from[1]) * (step + 1)) / steps}`,
  ),
  `button ${BUTTON_LEFT} 0`,
];

// Holds a finger down at a point for `ms`, then lifts it.
export const longPress = (x: number, y: number, ms: number) => [
  `touch down ${x} ${y}`,
  `wait ${ms}`,
  'touch up',
];

// Taps a finger at a point.
export const tap = (x: number, y: number) => [`touch down ${x} ${y}`, 'touch up'];

// Moves the pointer to a point and clicks the secondary button there.
export const rightClick = (x: number, y: number) => [
  `move ${x} ${y}`,
  `button ${BUTTON_RIGHT} 1`,
  `button ${BUTTON_RIGHT} 0`,
];

// Turns the wheel over a point, down for positive steps.
export const wheel = (x: number, y: number, steps: number) => [
  `move ${x} ${y}`,
  ...Array.from({length: Math.abs(steps)}, () => `scroll ${Math.sign(steps)}`),
];

// Presses and releases each key, by its name in KEY_CODES.
export const keys = (...names: string[]) =>
  names.flatMap(name => [`key ${KEY_CODES[name]} 1`, `key ${KEY_CODES[name]} 0`]);

// Presses a key while holding a modifier, by their names in KEY_CODES.
export const chord = (modifier: string, ...names: string[]) => [
  `key ${KEY_CODES[modifier]} 1`,
  ...keys(...names),
  `key ${KEY_CODES[modifier]} 0`,
];

// Before a scenario's input, between its events and after them.
const INPUT_DELAY_MS = 400;
const TIME_BETWEEN_EVENTS_MS = 30;
const INPUT_SETTLE_MS = 600;
const INPUT_ANSWER_TIMEOUT_MS = 5000;

// Sends a scenario's input to Weston's module, after the app has had the time
// that the host's development aids give it, and waits for the app to settle.
export async function sendInput(socketPath: string, commands: string[]) {
  const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
  await pause(INPUT_DELAY_MS);
  const socket = net.connect(socketPath);
  await new Promise((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('error', reject);
  });
  for (const command of commands) {
    if (command.startsWith('wait ')) {
      await pause(Number(command.slice('wait '.length)));
      continue;
    }
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`Weston did not answer ${command}`)),
        INPUT_ANSWER_TIMEOUT_MS,
      );
      socket.once('data', () => {
        clearTimeout(timer);
        resolve();
      });
      socket.write(`${command}\n`);
    });
    await pause(TIME_BETWEEN_EVENTS_MS);
  }
  socket.destroy();
  await pause(INPUT_SETTLE_MS);
}
