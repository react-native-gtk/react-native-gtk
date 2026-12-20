/**
 * The clipboard package's mocks, which @react-native-gtk/jest-preset loads
 * when the app has the package: the clipboard, which the app copies to, and
 * which the test reads and copies to as another app (from
 * `@react-native-gtk/clipboard/jest`).
 */

'use strict';

jest.mock('../src/NativeClipboard', () => require('./Clipboard'));
