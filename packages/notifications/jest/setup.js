/**
 * The notifications package's mocks, which @react-native-gtk/jest-preset
 * loads when the app has the package: notifications, which the desktop shows,
 * and which the test presses (from `@react-native-gtk/notifications/jest`).
 */

'use strict';

jest.mock('../src/NativeNotification', () => require('./Notifications'));
