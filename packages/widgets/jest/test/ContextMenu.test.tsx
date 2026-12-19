import {ContextMenu} from '@react-native-gtk/widgets';
import {render, screen, userEvent, within} from '@testing-library/react-native';
import {Text} from 'react-native';

test('opens on a long press, and a press chooses an item', async () => {
  const onReply = jest.fn();
  await render(
    <ContextMenu menu={[[{label: 'Reply', onSelect: onReply}, {label: 'Copy Text'}]]}>
      <Text>See you tomorrow</Text>
    </ContextMenu>,
  );
  expect(screen.queryByRole('menu')).not.toBeOnTheScreen();

  await userEvent.longPress(screen.getByText('See you tomorrow'));
  await userEvent.press(screen.getByRole('menuitem', {name: 'Reply'}));
  expect(onReply).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('menu')).not.toBeOnTheScreen();
});

test('opens no menu without items', async () => {
  await render(
    <ContextMenu menu={[]}>
      <Text>See you tomorrow</Text>
    </ContextMenu>,
  );
  await userEvent.longPress(screen.getByText('See you tomorrow'));
  expect(screen.queryByRole('menu')).not.toBeOnTheScreen();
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
