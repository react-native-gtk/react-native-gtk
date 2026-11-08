// Real input, as a scenario's steps list it: the commands the tests'
// Weston module (weston-input/) turns into a person's mouse, keyboard and
// finger, the helpers that make them, and what sends them.

import net from 'node:net';

// Linux's codes for what scenarios press (linux/input-event-codes.h).
const BUTTON_LEFT = 0x110;
export const BUTTON_RIGHT = 0x111;
export const KEY_CODES: Record<string, number> = {
  Escape: 1,
  '-': 12,
  '=': 13,
  Backspace: 14,
  Tab: 15,
  Return: 28,
  Control: 29,
  ';': 39,
  "'": 40,
  Shift: 42,
  ',': 51,
  '.': 52,
  '/': 53,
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

// Waits for the keyboard focus to move to another window than had it the
// last time the steps waited for it: a dialog's, which the input opened, or
// back from one it closed.
export const FOCUS_MOVED = 'focus-moved';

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
      `move ${Math.round(from[0] + ((to[0] - from[0]) * (step + 1)) / steps)} ` +
      `${Math.round(from[1] + ((to[1] - from[1]) * (step + 1)) / steps)}`,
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

// The keys of what text() types with Shift, on the US layout the tests'
// Weston has.
const SHIFTED: Record<string, string> = {
  '!': '1',
  '@': '2',
  '?': '/',
  ':': ';',
  '"': "'",
  _: '-',
  '+': '=',
};

// Types `text` as a person does on the keyboard, with Shift for capitals and
// the characters above, and Return for a newline.
export const text = (value: string) =>
  [...value].flatMap(character => {
    if (character === ' ') {
      return keys('Space');
    }
    if (character === '\n') {
      return keys('Return');
    }
    const lower = SHIFTED[character] ?? character.toLowerCase();
    if (KEY_CODES[lower] == null) {
      throw new Error(`text() cannot type ${JSON.stringify(character)}`);
    }
    return lower !== character ? chord('Shift', lower) : keys(lower);
  });

// How long Weston's module may take to answer a command, and to give the app
// the keyboard focus.
const ANSWER_TIMEOUT_MS = 5000;
const FOCUS_TIMEOUT_MS = 20_000;

// A connection to a Weston's module, which sends its commands one at a time,
// each once the module has answered the one before.
export class InputClient {
  #socket: net.Socket;
  #answers: ((answer: string) => void)[] = [];
  #received = '';
  // What releases the buttons, keys and finger still pressed.
  #releases = new Set<string>();

  private constructor(socket: net.Socket) {
    this.#socket = socket;
    socket.setEncoding('utf8');
    socket.on('data', (data: string) => {
      this.#received += data;
      const lines = this.#received.split('\n');
      this.#received = lines.pop() ?? '';
      for (const line of lines) {
        this.#answers.shift()?.(line);
      }
    });
  }

  static async connect(socketPath: string): Promise<InputClient> {
    const socket = net.connect(socketPath);
    await new Promise((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('error', reject);
    });
    return new InputClient(socket);
  }

  // Sends a command, and resolves to the module's answer once it has run it,
  // or rejects if the module does not know it.
  send(command: string): Promise<string> {
    const timeoutMs = command.startsWith('focus') ? FOCUS_TIMEOUT_MS : ANSWER_TIMEOUT_MS;
    return new Promise<string>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`Weston did not answer ${command}`)),
        timeoutMs,
      );
      this.#answers.push(answer => {
        clearTimeout(timer);
        if (answer === 'error') {
          reject(new Error(`there is no step "${command}"`));
        } else {
          resolve(answer);
        }
      });
      this.#socket.write(`${command}\n`);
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
    });
  }

  // Releases what is still pressed, as when a scenario fails between a press
  // and its release, so the next starts with nothing held.
  async releaseAll() {
    for (const release of [...this.#releases]) {
      await this.send(release);
    }
  }

  close() {
    this.#socket.destroy();
  }
}
