---
title: Testing apps
description: Test screens with Jest and React Native Testing Library, which find GTK's components as a person does.
---

An app's tests run in [Jest](https://jestjs.io), with
[React Native Testing Library](https://oss.callstack.com/react-native-testing-library/), as a React
Native app's do. New apps have them: `npm test` runs the tests in `__tests__/`.

```tsx
// __tests__/index.test.tsx
import {render, screen, userEvent} from '@testing-library/react-native';
import Home from '../app/index';

test('greets the name typed', async () => {
  const user = userEvent.setup();
  await render(<Home />);

  await user.type(screen.getByLabelText('Your name'), 'Ada');
  expect(screen.getByText('Hello, Ada!')).toBeOnTheScreen();
});
```

A test renders the app's JavaScript in Node, without GTK: it checks what a screen shows and how it
responds to presses and typing. How it looks is the running app's to check.

## The preset

`@react-native-gtk/jest-preset` is the app's Jest config, which `package.json` names:

```json
"jest": {
  "preset": "@react-native-gtk/jest-preset"
}
```

It builds on React Native's own preset, and resolves modules as Metro does for the app, so
`Platform.OS` is `'gtk'`, and `Platform.Version` the GTK version apps require, `42400`. It compiles
the code with the Babel config Metro gives the app, the app's `babel.config.js` if it has one, with
[the icons' plugin](/guides/icons/#only-the-icons-the-app-uses). It mocks what's native, the host's
modules and components, and runs the rest as the app does: the packages' JavaScript, React
Navigation and the router.

A test file that imports a dependency shipped as ES modules or TypeScript needs it compiled too.
The preset compiles React Native's, React Navigation's and `@react-native-gtk`'s. Add others to
`transformIgnorePatterns`, starting from the preset's:

```json
"jest": {
  "preset": "@react-native-gtk/jest-preset",
  "transformIgnorePatterns": [
    "node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-native-gtk|@react-navigation|some-package)/)"
  ]
}
```

## GTK's components in tests

A component GTK draws shows in a test as a person perceives it, so the Testing Library's queries
find it by its text, role, name and state, and a press does what a click does:

| Component | In a test |
| --- | --- |
| [`Button`](/reference/components/#button), and `Button` from `react-native` | A `button`, named by its title or its `accessibilityLabel`. A press calls `onPress`, unless it's disabled. |
| [`MenuButton`](/reference/components/#menubutton) | A `button`, `expanded` while its menu is open. A press opens or closes the `menu`, whose items are each a `menuitem`, or a `checkbox` with a check mark, `checked` or not. A press on an item chooses it and closes the menu. One with a submenu shows the submenu instead, after an item named after it that goes back. |
| [`ContextMenu`](/reference/components/#contextmenu) | A long press opens its menu, as a finger's does, with items as `MenuButton`'s. |
| [`ListBox`](/reference/components/#list-box) and `ListBoxFlatList` | A `list` of rows, each a `listitem` named by what it holds, and `selected` as its prop says. A press on a row selects it, if the list lets a person select it, then activates it. |
| [`Entry`, `SearchEntry` and `PasswordEntry`](/reference/components/#entry) | `TextInput`s. |
| [`Svg`](/reference/components/#svg) and [icons](/guides/icons/) | An `img`, named by its `accessibilityLabel`, or nothing without one, as it's decoration. |
| The Adwaita package's [`Text`](/guides/adwaita/#text) | Text, in GNOME's default fonts. |

```tsx
await user.press(screen.getByRole('button', {name: 'Options'}));
await user.press(screen.getByRole('menuitem', {name: 'Rename'}));

expect(screen.getByRole('listitem', {name: 'Inbox'})).toBeSelected();
```

The Adwaita package's other components show in a test as their native components, with their props,
and a test finds them by `testID`.

A native package of the app's own has its components and modules mocked as React Native's preset
mocks them: a component shows as an element named after it, with its props, and a module needs a
mock of the app's, in a setup file Jest runs before each test file:

```json
"jest": {
  "preset": "@react-native-gtk/jest-preset",
  "setupFiles": ["<rootDir>/jest.setup.js"]
}
```

```js
// jest.setup.js
jest.mock('./packages/weather/src/NativeWeather', () => ({
  __esModule: true,
  default: {getForecast: jest.fn(async () => [])},
}));
```
