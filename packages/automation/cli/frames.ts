/**
 * The app's frames, from the marks GTK makes in it (`marks`, with `profile`):
 * each `Frameclock cycle`, and the `Presented window` that says when the
 * desktop showed it. Once a cycle has drawn and committed a frame, GTK's frame
 * clock waits for the desktop to say it showed before it starts another
 * cycle, so a presentation is the frame of the last cycle that ended before
 * it. A cycle that drew nothing new has none.
 */

import type {Mark} from '../protocol.ts';

/**
 * A frame of the app: when GTK's frame clock started it, and how long it
 * took to update, lay out and draw, in microseconds on the monotonic clock,
 * as `launch`'s `spawnedUs`; and when the desktop showed it, unless it drew
 * nothing new.
 */
export type Frame = {
  startUs: number;
  durationUs: number;
  presentedUs?: number;
};

/**
 * The frames of the process `pid`, the app `launch` started, in time order,
 * from its marks, as `marks` gives them. GTK's marks don't say which window
 * they belong to, so with several windows open, their frames mix.
 */
export function frames(marks: readonly Mark[], pid: number): Frame[] {
  const own = marks
    .filter(
      mark =>
        mark.pid === pid &&
        mark.group === 'GTK' &&
        (mark.name === 'Frameclock cycle' || mark.name === 'Presented window'),
    )
    .toSorted((a, b) => a.atUs - b.atUs);
  const result: Frame[] = [];
  // The frames since the last presentation, which the next may be of.
  let waiting: Frame[] = [];
  for (const mark of own) {
    if (mark.name === 'Frameclock cycle') {
      const frame = {startUs: mark.atUs, durationUs: mark.durationUs};
      result.push(frame);
      waiting.push(frame);
    } else {
      const presentedUs = mark.atUs;
      const ended = (frame: Frame) => frame.startUs + frame.durationUs <= presentedUs;
      const shown = waiting.findLast(ended);
      if (shown != null) {
        shown.presentedUs = presentedUs;
      }
      // Those that ended before it drew nothing new, or showed now.
      waiting = waiting.filter(frame => !ended(frame));
    }
  }
  return result;
}
