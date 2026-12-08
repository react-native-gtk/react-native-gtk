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

test('is named by its tooltip without a label or a title, as GTK names it', async () => {
  await render(<Button icon={HeartIcon} tooltip="Add to favorites" />);
  expect(screen.getByRole('button', {name: 'Add to favorites'})).toBeOnTheScreen();
});

test('is described by its tooltip without a hint', async () => {
  await render(<Button icon={HeartIcon} accessibilityLabel="Like" tooltip="Like the message" />);
  const button = screen.getByRole('button', {name: 'Like'});
  expect(button).toHaveProp('accessibilityHint', 'Like the message');
});

test('keeps its label and hint over its tooltip', async () => {
  await render(
    <Button
      icon={HeartIcon}
      accessibilityLabel="Send"
      accessibilityHint="Sends the message now"
      tooltip="Send the message"
    />,
  );
  const button = screen.getByRole('button', {name: 'Send'});
  expect(button).toHaveProp('accessibilityHint', 'Sends the message now');
});

test("leaves React Native's Button to throw, naming this one", async () => {
  const error = jest.spyOn(console, 'error').mockImplementation(() => {});
  await expect(render(<ReactNativeButton title="Send" onPress={() => {}} />)).rejects.toThrow(
    "Use Button from '@react-native-gtk/gtk/components'",
  );
  error.mockRestore();
});
