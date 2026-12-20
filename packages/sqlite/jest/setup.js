/**
 * The SQLite package's mocks, which @react-native-gtk/jest-preset loads when
 * the app has the package: its native module, on Node's SQLite, with
 * databases in memory, which each test starts without.
 */

'use strict';

jest.mock('../src/NativeSQLite', () => require('./SQLite'));
