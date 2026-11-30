import {Button} from '@react-native-gtk/gtk/components';
import {HeartIcon} from '@react-native-gtk/icons';
import {fireEvent, render, screen, userEvent} from '@testing-library/react-native';
import {Button as ReactNativeButton} from 'react-native';

test('is a button named by its title, which a press presses', async () => {
  const onPress = jest.fn();
  await render(<Button title="Save" onPress={onPress} />);
  const button = screen.getByRole('button', {name: 'Save'});
  expect(button).toBeEnabled();

  await userEvent.press(button);
  await fireEvent.press(screen.getByText('Save'));
  expect(onPress).toHaveBeenCalledTimes(2);
});

test("isn't pressed while it's disabled", async () => {
  const onPress = jest.fn();
  await render(<Button title="Save" disabled onPress={onPress} />);
  const button = screen.getByRole('button', {name: 'Save'});
  expect(button).toBeDisabled();

  await userEvent.press(button);
  expect(onPress).not.toHaveBeenCalled();
});

test('is named by its label without a title', async () => {
  await render(<Button icon={HeartIcon} accessibilityLabel="Like" />);
  expect(screen.getByRole('button', {name: 'Like'})).toBeOnTheScreen();
});

test("is React Native's Button", async () => {
  const onPress = jest.fn();
  await render(<ReactNativeButton title="Send" onPress={onPress} />);
  await userEvent.press(screen.getByRole('button', {name: 'Send'}));
  expect(onPress).toHaveBeenCalled();
});
