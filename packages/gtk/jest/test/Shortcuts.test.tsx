import {ContextMenu} from '@react-native-gtk/gtk/context-menu';
import {MenuButton} from '@react-native-gtk/gtk/menu-button';
import {Shortcuts} from '@react-native-gtk/gtk/shortcuts';
import {fireEvent, render, screen, userEvent, within} from '@testing-library/react-native';
import {Text} from 'react-native';

test('runs what a shortcut does', async () => {
  const onNew = jest.fn();
  const onFind = jest.fn();
  await render(
    <Shortcuts testID="shortcuts" shortcuts={{'<Control>n': onNew, '<Control>f': onFind}}>
      <Text>Chats</Text>
    </Shortcuts>,
  );
  expect(screen.getByText('Chats')).toBeOnTheScreen();

  fireEvent(screen.getByTestId('shortcuts'), 'shortcut', {nativeEvent: {trigger: '<Control>f'}});
  expect(onFind).toHaveBeenCalledTimes(1);
  expect(onNew).not.toHaveBeenCalled();
});

test("shows a menu item's shortcut, apart from its name", async () => {
  await render(
    <MenuButton
      title="Options"
      menu={[[{label: 'New Chat', shortcut: '<Control>n'}, {label: 'Preferences'}]]}
    />,
  );
  await userEvent.press(screen.getByRole('button', {name: 'Options'}));
  expect(within(screen.getByRole('menuitem', {name: 'New Chat'})).getByText('Ctrl+N')).toBeTruthy();
  expect(screen.getByRole('menuitem', {name: 'Preferences'})).toHaveTextContent('Preferences', {
    exact: true,
  });
});

test("shows a context menu item's shortcut", async () => {
  await render(
    <ContextMenu menu={[[{label: 'Copy Text', shortcut: '<Control><Shift>c'}]]}>
      <Text>See you tomorrow</Text>
    </ContextMenu>,
  );
  await userEvent.longPress(screen.getByText('See you tomorrow'));
  expect(
    within(screen.getByRole('menuitem', {name: 'Copy Text'})).getByText('Ctrl+Shift+C'),
  ).toBeTruthy();
});
