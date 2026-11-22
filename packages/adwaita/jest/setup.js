/**
 * The Adwaita package's mocks, which @react-native-gtk/jest-preset loads after
 * the gtk package's, when the app has the package.
 */

'use strict';

jest.mock('../src/NativeAdwaitaFonts', () => require('./NativeAdwaitaFonts'));
