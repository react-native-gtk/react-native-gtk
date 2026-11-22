/**
 * The video package's mocks, which @react-native-gtk/jest-preset loads when
 * the app has the package: players, which load and play only as the test
 * moves them forward (from `@react-native-gtk/video/jest`). A VideoView shows
 * as React Native's preset shows a native component.
 */

'use strict';

jest.mock('../src/NativeVideoPlayer', () => require('./VideoPlayers'));
