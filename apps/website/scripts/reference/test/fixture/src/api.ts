/** A mode. */
export type Mode = 'on' | 'off';

/** Modes, in order. */
export type Modes = Mode[];

/** What a counter starts with. */
export type Options = {
  /** Where it starts. */
  start: number;
  // No doc comment: the tests expect it in `missing`.
  step?: number;
};

/**
 * Counts.
 *
 * @example
 * ```tsx
 * const counter = new Counter({start: 1});
 * ```
 */
export class Counter {
  /**
   * Makes a counter.
   *
   * @param options Where it starts.
   */
  constructor(options: Options) {
    this.count = options.start;
  }

  /** What it counted. */
  count: number;

  #secret = 0;

  private hidden = 0;

  /**
   * A counter at zero.
   *
   * @returns The new counter.
   */
  static zero(): Counter {
    return new Counter({start: 0});
  }

  /**
   * Adds to the count.
   *
   * @param by How much.
   */
  add(by: number = 1): void {
    this.count += by + this.#secret + this.hidden;
  }
}

/**
 * A count in state.
 *
 * @param initial What it starts at.
 * @param T What it counts.
 * @param missing A parameter it doesn't have.
 * @returns The count.
 * @retruns A typo.
 */
export function useCounter<T extends number = number>(initial: T): T {
  return initial;
}

/** A counter as a function, with its name. */
export type Named = {
  (start: number): Counter;
  /** What it's called. */
  label: string;
};

/** The limits, which no one makes. */
export class Limits {
  private constructor() {}

  /** The most it counts. */
  static readonly most = 10;
}

/** The settings. */
export const settings = {
  /**
   * Turns it on or off.
   *
   * @param mode On or off.
   */
  set: (mode: Mode) => {
    settings.mode = mode;
  },
  /** The mode. */
  mode: 'off' as Mode,
};
