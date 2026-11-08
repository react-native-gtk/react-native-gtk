/**
 * Real input: the commands the driver's Weston module (weston-input/) turns
 * into a person's mouse, keyboard and finger, and their resizing of the
 * window, the helpers that make them, and what sends them.
 */

import net from 'node:net';
import readline from 'node:readline';
import {setTimeout as pause} from 'node:timers/promises';

type Point = [x: number, y: number];

// Linux's codes for what the helpers press (linux/input-event-codes.h).
const BUTTON_LEFT = 0x110;
const BUTTON_RIGHT = 0x111;
// The keyboard's rows of letters and digits, from the code of the first.
const KEY_ROWS: [string, number][] = [
  ['1234567890', 2],
  ['qwertyuiop', 16],
  ['asdfghjkl', 30],
  ['zxcvbnm', 44],
];
const KEY_CODES = new Map<string, number>([
  ['Escape', 1],
  ['-', 12],
  ['=', 13],
  ['Backspace', 14],
  ['Tab', 15],
  ['[', 26],
  [']', 27],
  ['Return', 28],
  ['Control', 29],
  [';', 39],
  ["'", 40],
  ['`', 41],
  ['Shift', 42],
  ['\\', 43],
  [',', 51],
  ['.', 52],
  ['/', 53],
  ['Alt', 56],
  ['Space', 57],
  ['Home', 102],
  ['Up', 103],
  ['Page_Up', 104],
  ['Left', 105],
  ['Right', 106],
  ['End', 107],
  ['Down', 108],
  ['Page_Down', 109],
  ['Delete', 111],
  ['Super', 125],
  // KEY_COMPOSE, which the keymap makes Menu.
  ['Menu', 127],
  ...Array.from({length: 12}, (_, index): [string, number] => [
    `F${index + 1}`,
    index < 10 ? 59 + index : 77 + index,
  ]),
  ...KEY_ROWS.flatMap(([row, first]) =>
    [...row].map((key, index): [string, number] => [key, first + index]),
  ),
]);

// The keys of what text() types with Shift, on the US layout the driver's
// Weston has.
const SHIFTED = new Map(
  Object.entries({
    '!': '1',
    '@': '2',
    '#': '3',
    $: '4',
    '%': '5',
    '^': '6',
    '&': '7',
    '*': '8',
    '(': '9',
    ')': '0',
    _: '-',
    '+': '=',
    '{': '[',
    '}': ']',
    '|': '\\',
    ':': ';',
    '"': "'",
    '~': '`',
    '<': ',',
    '>': '.',
    '?': '/',
  }),
);

/**
 * Waits for the keyboard focus to move to another window than had it the
 * last time the input waited for it: a dialog's, which the input opened, or
 * back from one it closed.
 */
export const FOCUS_MOVED = 'focus-moved';

/** Moves the pointer to a point and clicks there. */
export const click = (x: number, y: number): string[] => [
  `move ${x} ${y}`,
  `button ${BUTTON_LEFT} 1`,
  `button ${BUTTON_LEFT} 0`,
];

/** Presses at one point, moves in `steps` to another, and releases. */
export const drag = (from: Point, to: Point, steps = 5): string[] => [
  `move ${from[0]} ${from[1]}`,
  `button ${BUTTON_LEFT} 1`,
  ...Array.from(
    {length: steps},
    (_, step) =>
      `move ${Math.round(from[0] + ((to[0] - from[0]) * (step + 1)) / steps)} ` +
      `${Math.round(from[1] + ((to[1] - from[1]) * (step + 1)) / steps)}`,
  ),
  `button ${BUTTON_LEFT} 0`,
];

/** Holds a finger down at a point for `ms`, then lifts it. */
export const longPress = (x: number, y: number, ms: number): string[] => [
  `touch down ${x} ${y}`,
  `wait ${ms}`,
  'touch up',
];

/** Taps a finger at a point. */
export const tap = (x: number, y: number): string[] => [`touch down ${x} ${y}`, 'touch up'];

/** Moves the pointer to a point and clicks the secondary button there. */
export const rightClick = (x: number, y: number): string[] => [
  `move ${x} ${y}`,
  `button ${BUTTON_RIGHT} 1`,
  `button ${BUTTON_RIGHT} 0`,
];

/** Turns the wheel over a point, down for positive steps. */
export const wheel = (x: number, y: number, steps: number): string[] => [
  `move ${x} ${y}`,
  ...Array.from({length: Math.abs(steps)}, () => `scroll ${Math.sign(steps)}`),
];

/**
 * Resizes the window that has the keyboard focus, its title bar included, as
 * dragging its edge does, down to its minimum size. Only the desktop shell's
 * windows resize: the kiosk shell shows them full screen.
 */
export const resize = (width: number, height: number): string[] => [`resize ${width} ${height}`];

/** A key's code, by its name in KEY_CODES. */
function keyCode(name: string): number {
  const code = KEY_CODES.get(name);
  if (code == null) {
    throw new Error(`there is no key "${name}"; the keys are ${[...KEY_CODES.keys()].join(' ')}`);
  }
  return code;
}

/** Presses and releases each key, by its name in KEY_CODES. */
export const keys = (...names: string[]): string[] =>
  names.flatMap(name => [`key ${keyCode(name)} 1`, `key ${keyCode(name)} 0`]);

/** Presses keys while holding a modifier, by their names in KEY_CODES. */
export const chord = (modifier: string, ...names: string[]): string[] => [
  `key ${keyCode(modifier)} 1`,
  ...keys(...names),
  `key ${keyCode(modifier)} 0`,
];

/**
 * Types `value` as a person does on the keyboard, with Shift for capitals and
 * the characters above, and Return for a newline.
 */
export const text = (value: string): string[] =>
  [...value].flatMap(character => {
    if (character === ' ') {
      return keys('Space');
    }
    if (character === '\n') {
      return keys('Return');
    }
    const lower = SHIFTED.get(character) ?? character.toLowerCase();
    if (!KEY_CODES.has(lower)) {
      throw new Error(`text() cannot type ${JSON.stringify(character)}`);
    }
    return lower !== character ? chord('Shift', lower) : keys(lower);
  });

// How long Weston's module may take to answer a command, and to give the app
// the keyboard focus.
const ANSWER_TIMEOUT_MS = 5000;
const FOCUS_TIMEOUT_MS = 20_000;
// Between input commands, and after the last before the app is looked at, for
// the app to settle.
const TIME_BETWEEN_EVENTS_MS = 30;
const INPUT_SETTLE_MS = 600;

/**
 * A connection to a Weston's module, which sends its commands one at a time,
 * each once the module has answered the one before.
 */
export class InputClient {
  #socket: net.Socket;
  #answers: ((answer: string) => void)[] = [];
  // What releases the buttons, keys and finger still pressed.
  #releases = new Set<string>();
  // Whether input was sent since the app last settled.
  #settled = true;

  constructor(socket: net.Socket) {
    this.#socket = socket;
    readline.createInterface({input: socket}).on('line', answer => this.#answers.shift()?.(answer));
  }

  /** Connects to the module of a Weston, at its input socket. */
  static async connect(socketPath: string): Promise<InputClient> {
    const socket = net.connect(socketPath);
    await new Promise((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('error', reject);
    });
    return new InputClient(socket);
  }

  /**
   * Sends a command, and resolves to the module's answer once it has run it,
   * or rejects with why if the module does not know it or could not run it,
   * or has not answered in `timeoutMs`.
   */
  send(
    command: string,
    timeoutMs = command.startsWith('focus') ? FOCUS_TIMEOUT_MS : ANSWER_TIMEOUT_MS,
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`Weston did not answer ${command}`)),
        timeoutMs,
      );
      this.#answers.push(answer => {
        clearTimeout(timer);
        if (answer === 'error' || answer.startsWith('error ')) {
          reject(new Error(`${command}: ${answer.slice('error '.length)}`));
        } else {
          resolve(answer);
        }
      });
      this.#socket.write(`${command}\n`);
      this.#track(command);
    });
  }

  /**
   * Sends input commands as a person makes them, with time between them for
   * the app to handle each. `wait <ms>` waits between them, as in a long
   * press.
   */
  async perform(commands: string[]): Promise<void> {
    for (const command of commands) {
      const wait = /^wait (\d+)$/.exec(command);
      if (wait != null) {
        await pause(Number(wait[1]));
        continue;
      }
      await this.send(command);
      await pause(TIME_BETWEEN_EVENTS_MS);
      this.#settled = false;
    }
  }

  /** Resolves once the app has settled after the input `perform` sent. */
  async settle(): Promise<void> {
    if (!this.#settled) {
      await pause(INPUT_SETTLE_MS);
      this.#settled = true;
    }
  }

  /**
   * Releases what is still pressed, as when input stops between a press and
   * its release, so what comes next starts with nothing held.
   */
  async releaseAll(): Promise<void> {
    for (const release of [...this.#releases]) {
      await this.send(release);
    }
  }

  close(): void {
    this.#socket.destroy();
  }

  // Keeps what releases what `command` presses, until it is released.
  #track(command: string) {
    const press = /^(button|key) (\d+) ([01])$/.exec(command);
    if (press != null) {
      const release = `${press[1]} ${press[2]} 0`;
      if (press[3] === '1') {
        this.#releases.add(release);
      } else {
        this.#releases.delete(release);
      }
    } else if (command.startsWith('touch down ')) {
      this.#releases.add('touch up');
    } else if (command === 'touch up') {
      this.#releases.delete('touch up');
    }
  }
}
