/**
 * Real input: the commands the driver's Weston module (weston-input/) turns
 * into a person's mouse, keyboard and finger, the helpers that make them, and
 * what sends them.
 */

'use strict';

const net = require('node:net');

// Linux's codes for what the helpers press (linux/input-event-codes.h).
const BUTTON_LEFT = 0x110;
const BUTTON_RIGHT = 0x111;
/** @type {Record<string, number>} */
const KEY_CODES = {
  Escape: 1,
  '-': 12,
  '=': 13,
  Backspace: 14,
  Tab: 15,
  '[': 26,
  ']': 27,
  Return: 28,
  Control: 29,
  ';': 39,
  "'": 40,
  '`': 41,
  Shift: 42,
  '\\': 43,
  ',': 51,
  '.': 52,
  '/': 53,
  Alt: 56,
  Space: 57,
  Home: 102,
  Up: 103,
  Page_Up: 104,
  Left: 105,
  Right: 106,
  End: 107,
  Down: 108,
  Page_Down: 109,
  Delete: 111,
  Super: 125,
  // KEY_COMPOSE, which the keymap makes Menu.
  Menu: 127,
  ...Object.fromEntries(
    Array.from({length: 12}, (_, index) => [`F${index + 1}`, index < 10 ? 59 + index : 77 + index]),
  ),
  ...Object.fromEntries(
    [
      ['1234567890', 2],
      ['qwertyuiop', 16],
      ['asdfghjkl', 30],
      ['zxcvbnm', 44],
    ].flatMap(([row, first]) =>
      [.../** @type {string} */ (row)].map((key, index) => [
        key,
        /** @type {number} */ (first) + index,
      ]),
    ),
  ),
};

// Waits for the keyboard focus to move to another window than had it the
// last time the input waited for it: a dialog's, which the input opened, or
// back from one it closed.
const FOCUS_MOVED = 'focus-moved';

/**
 * Moves the pointer to a point and clicks there.
 *
 * @param {number} x
 * @param {number} y
 */
const click = (x, y) => [`move ${x} ${y}`, `button ${BUTTON_LEFT} 1`, `button ${BUTTON_LEFT} 0`];

/**
 * Presses at one point, moves in `steps` to another, and releases.
 *
 * @param {[number, number]} from
 * @param {[number, number]} to
 * @returns {string[]}
 */
const drag = (from, to, steps = 5) => [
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

/**
 * Holds a finger down at a point for `ms`, then lifts it.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} ms
 */
const longPress = (x, y, ms) => [`touch down ${x} ${y}`, `wait ${ms}`, 'touch up'];

/**
 * Taps a finger at a point.
 *
 * @param {number} x
 * @param {number} y
 */
const tap = (x, y) => [`touch down ${x} ${y}`, 'touch up'];

/**
 * Moves the pointer to a point and clicks the secondary button there.
 *
 * @param {number} x
 * @param {number} y
 */
const rightClick = (x, y) => [
  `move ${x} ${y}`,
  `button ${BUTTON_RIGHT} 1`,
  `button ${BUTTON_RIGHT} 0`,
];

/**
 * Turns the wheel over a point, down for positive steps.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} steps
 */
const wheel = (x, y, steps) => [
  `move ${x} ${y}`,
  ...Array.from({length: Math.abs(steps)}, () => `scroll ${Math.sign(steps)}`),
];

/**
 * Presses and releases each key, by its name in KEY_CODES.
 *
 * @param {...string} names
 */
const keys = (...names) =>
  names.flatMap(name => [`key ${keyCode(name)} 1`, `key ${keyCode(name)} 0`]);

/**
 * A key's code, by its name in KEY_CODES.
 *
 * @param {string} name
 */
function keyCode(name) {
  if (!Object.hasOwn(KEY_CODES, name)) {
    throw new Error(`there is no key "${name}"; the keys are ${Object.keys(KEY_CODES).join(' ')}`);
  }
  return KEY_CODES[name];
}

/**
 * Presses keys while holding a modifier, by their names in KEY_CODES.
 *
 * @param {string} modifier
 * @param {...string} names
 */
const chord = (modifier, ...names) => [
  `key ${keyCode(modifier)} 1`,
  ...keys(...names),
  `key ${keyCode(modifier)} 0`,
];

// The keys of what text() types with Shift, on the US layout the driver's
// Weston has.
/** @type {Record<string, string>} */
const SHIFTED = {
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
};

/**
 * Types `value` as a person does on the keyboard, with Shift for capitals and
 * the characters above, and Return for a newline.
 *
 * @param {string} value
 * @returns {string[]}
 */
const text = value =>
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
// Between input commands, and after the last before the app is looked at, for
// the app to settle.
const TIME_BETWEEN_EVENTS_MS = 30;
const INPUT_SETTLE_MS = 600;

/** @param {number} ms */
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

/**
 * A connection to a Weston's module, which sends its commands one at a time,
 * each once the module has answered the one before.
 */
class InputClient {
  /** @type {net.Socket} */
  #socket;
  /** @type {((answer: string) => void)[]} */
  #answers = [];
  #received = '';
  // What releases the buttons, keys and finger still pressed.
  /** @type {Set<string>} */
  #releases = new Set();
  // Whether input was sent since the app last settled.
  #settled = true;

  /** @param {net.Socket} socket */
  constructor(socket) {
    this.#socket = socket;
    socket.setEncoding('utf8');
    socket.on('data', data => {
      this.#received += data;
      const lines = this.#received.split('\n');
      this.#received = lines.pop() ?? '';
      for (const line of lines) {
        this.#answers.shift()?.(line);
      }
    });
  }

  /**
   * Connects to the module of a Weston, at its input socket.
   *
   * @param {string} socketPath
   * @returns {Promise<InputClient>}
   */
  static async connect(socketPath) {
    const socket = net.connect(socketPath);
    await new Promise((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('error', reject);
    });
    return new InputClient(socket);
  }

  /**
   * Sends a command, and resolves to the module's answer once it has run it,
   * or rejects if the module does not know it.
   *
   * @param {string} command
   * @param {number} [timeoutMs] how long the module may take to answer
   * @returns {Promise<string>}
   */
  send(command, timeoutMs = command.startsWith('focus') ? FOCUS_TIMEOUT_MS : ANSWER_TIMEOUT_MS) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`Weston did not answer ${command}`)),
        timeoutMs,
      );
      this.#answers.push(answer => {
        clearTimeout(timer);
        if (answer === 'error') {
          reject(new Error(`there is no input command "${command}"`));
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

  /**
   * Sends input commands as a person makes them, with time between them for
   * the app to handle each. `wait <ms>` waits between them, as in a long
   * press.
   *
   * @param {string[]} commands
   */
  async perform(commands) {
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
  async settle() {
    if (!this.#settled) {
      await pause(INPUT_SETTLE_MS);
      this.#settled = true;
    }
  }

  /**
   * Releases what is still pressed, as when input stops between a press and
   * its release, so what comes next starts with nothing held.
   */
  async releaseAll() {
    for (const release of [...this.#releases]) {
      await this.send(release);
    }
  }

  close() {
    this.#socket.destroy();
  }
}

module.exports = {
  FOCUS_MOVED,
  InputClient,
  chord,
  click,
  drag,
  keys,
  longPress,
  rightClick,
  tap,
  text,
  wheel,
};
