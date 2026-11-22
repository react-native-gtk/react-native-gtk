/**
 * The file system package's mocks, which @react-native-gtk/jest-preset loads
 * when the app has the package: its native module, on a file system in
 * memory, which each test starts empty, and whose file dialogs the test
 * answers (chooseFiles, from `@react-native-gtk/file-system/jest`).
 */

'use strict';

jest.mock('../src/NativeFileSystem', () => require('./FileSystem'));
