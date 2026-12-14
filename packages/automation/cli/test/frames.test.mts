// How frames() makes frames of GTK's marks: of marks recorded from the tests
// app's Animations screen (fixtures/animations-marks.json), as `marks` gave
// them, and of marks made up for what a recording rarely shows.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {it} from 'node:test';

import type {Mark} from '../../protocol.ts';
import {frames} from '../frames.ts';

const RECORDED = JSON.parse(
  fs.readFileSync(path.join(import.meta.dirname, 'fixtures/animations-marks.json'), 'utf8'),
) as {pid: number; marks: Mark[]};

const PID = 7;

function mark(name: string, atUs: number, durationUs = 0, pid = PID): Mark {
  return {pid, group: 'GTK', name, message: '', atUs, durationUs};
}

it('pairs each frame with when the desktop showed it', () => {
  const recorded = frames(RECORDED.marks, RECORDED.pid);
  assert.equal(recorded.length, 22);
  assert.equal(recorded.filter(frame => frame.presentedUs != null).length, 19);
  for (const frame of recorded) {
    if (frame.presentedUs != null) {
      assert.ok(frame.presentedUs >= frame.startUs + frame.durationUs, 'shown once drawn');
    }
  }
  // The first frame shows; the two after it draw nothing new.
  assert.deepEqual(
    recorded.slice(0, 3).map(frame => frame.presentedUs != null),
    [true, false, false],
  );
  // A frame that took 35 ms shows at the refresh after the one it missed, 50
  // ms after it started, then the animation's frames show at each refresh,
  // but the last, which the app closed before it showed.
  const slow = recorded.find(frame => frame.durationUs > 30_000 && frame.durationUs < 40_000)!;
  assert.equal(Math.round((slow.presentedUs! - slow.startUs) / 1000), 50);
  assert.equal(recorded.at(-1)!.presentedUs, undefined);
  const shown = recorded.slice(-13, -1).map(frame => frame.presentedUs!);
  for (let i = 1; i < shown.length; i++) {
    assert.equal(Math.round((shown[i] - shown[i - 1]) / 1000), 17);
  }
});

it('leaves out what is no frame of the app', () => {
  const marks = [
    // Before any frame, and of another process.
    mark('Presented window', 50),
    mark('Frameclock cycle', 100, 10, PID + 1),
    mark('Presented window', 116, 0, PID + 1),
    // Not a frame.
    mark('Frameclock paint', 100, 8),
    {...mark('Frameclock cycle', 100, 10), group: 'GLib'},
  ];
  assert.deepEqual(frames(marks, PID), []);
});

it('pairs frames whatever order their marks came in', () => {
  // As `marks` gives them: a frame's mark comes once it ends.
  const marks = [
    mark('Presented window', 120),
    mark('Frameclock cycle', 140, 1),
    mark('Frameclock cycle', 100, 10),
  ];
  assert.deepEqual(frames(marks, PID), [
    {startUs: 100, durationUs: 10, presentedUs: 120},
    {startUs: 140, durationUs: 1},
  ]);
});

it('keeps a frame that ends after a presentation for the next', () => {
  const marks = [
    mark('Frameclock cycle', 100, 5),
    mark('Frameclock cycle', 110, 30),
    mark('Presented window', 120),
    mark('Presented window', 150),
  ];
  assert.deepEqual(frames(marks, PID), [
    {startUs: 100, durationUs: 5, presentedUs: 120},
    {startUs: 110, durationUs: 30, presentedUs: 150},
  ]);
});
