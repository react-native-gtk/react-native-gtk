import {ContextMenu} from '@react-native-gtk/gtk/context-menu';
import {render, screen, userEvent} from '@testing-library/react-native';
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
