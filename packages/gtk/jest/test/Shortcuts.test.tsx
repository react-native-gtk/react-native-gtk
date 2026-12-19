import {Shortcuts} from '@react-native-gtk/gtk';
import {fireEvent, render, screen} from '@testing-library/react-native';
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
