// Compares what a scenario saved with its references.

import {type Image, writePng} from './png.mts';

// A pixel differs when one of its channels differs by more than this, and a
// screenshot when more pixels than this differ. Rendering is the same from run
// to run; a library update moves antialiased edges by a few levels, or a few
// pixels by more. A change of the screen's own moves many pixels: a changed
// character, or a shadow or a highlight as faint as libadwaita's, a few
// percent of black or white.
const CHANNEL_TOLERANCE = 4;
const MAX_DIFFERING_PIXELS = 16;

// Returns where two texts differ, or null: `what`, an accessibility tree or
// what the app shows on the desktop.
export function compareText(expected: string, actual: string, what: string): string | null {
  if (expected === actual) {
    return null;
  }
  const expectedLines = expected.split('\n');
  const actualLines = actual.split('\n');
  const line = expectedLines.findIndex(
    (expectedLine, index) => expectedLine !== actualLines[index],
  );
  const index = line === -1 ? expectedLines.length : line;
  return (
    `${what} differs at line ${index + 1}:\n` +
    `      expected: ${expectedLines[index] ?? '(the end)'}\n` +
    `      actual:   ${actualLines[index] ?? '(the end)'}`
  );
}

// Returns why the images differ, or null, but in `moving`. Writes a diff image
// when they do: the reference, faded, with differing pixels in red.
export function compareImages(
  expected: Image,
  actual: Image,
  diffPath: string,
  moving: [number, number, number, number][],
): string | null {
  if (expected.width !== actual.width || expected.height !== actual.height) {
    return (
      `the screenshot is ${actual.width}x${actual.height}, the reference ` +
      `${expected.width}x${expected.height}`
    );
  }
  const diff = Buffer.alloc(expected.pixels.length);
  let differing = 0;
  for (let offset = 0; offset < expected.pixels.length; offset += 4) {
    const x = (offset / 4) % expected.width;
    const y = Math.floor(offset / 4 / expected.width);
    const isMoving = moving.some(
      ([left, top, width, height]) => x >= left && x < left + width && y >= top && y < top + height,
    );
    let differs = false;
    for (let channel = 0; channel < 4 && !isMoving; channel++) {
      if (
        Math.abs(expected.pixels[offset + channel] - actual.pixels[offset + channel]) >
        CHANNEL_TOLERANCE
      ) {
        differs = true;
      }
    }
    if (differs) {
      differing++;
      diff.set([255, 0, 0, 255], offset);
    } else {
      // The reference's brightness over white, faded.
      const [red, green, blue, alpha] = expected.pixels.subarray(offset, offset + 4);
      const brightness = ((red + green + blue) / 3) * (alpha / 255) + (255 - alpha);
      const gray = 191 + brightness / 4;
      diff.set([gray, gray, gray, 255], offset);
    }
  }
  if (differing <= MAX_DIFFERING_PIXELS) {
    return null;
  }
  writePng(diffPath, expected.width, expected.height, diff);
  return `${differing} of ${expected.width * expected.height} pixels differ`;
}
