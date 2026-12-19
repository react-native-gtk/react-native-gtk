import {AppWindow, useAppWindow, useWindowState} from '@react-native-gtk/gtk';
import {act, render, screen, userEvent} from '@testing-library/react-native';
import {AppRegistry, Pressable, Text, View, useWindowDimensions} from 'react-native';

function State() {
  const window = useAppWindow();
  const {maximized, fullscreen, active} = useWindowState();
  const {width, height} = useWindowDimensions();
  return (
    <View>
      <Text>{`maximized ${maximized}, fullscreen ${fullscreen}, active ${active}`}</Text>
      <Text>{`${width} x ${height}`}</Text>
      <Pressable accessibilityRole="button" onPress={window.maximize}>
        <Text>Maximize</Text>
      </Pressable>
    </View>
  );
}

test('follows the window as the app changes it', async () => {
  await render(<State />);
  expect(screen.getByText('maximized false, fullscreen false, active true')).toBeOnTheScreen();
  expect(screen.getByText('800 x 600')).toBeOnTheScreen();

  await userEvent.press(screen.getByRole('button', {name: 'Maximize'}));
  expect(screen.getByText('maximized true, fullscreen false, active true')).toBeOnTheScreen();
});

test('starts each test with the window as it opens', async () => {
  await render(<State />);
  expect(screen.getByText('maximized false, fullscreen false, active true')).toBeOnTheScreen();
});

test('opens a window of its own for a component', async () => {
  AppRegistry.registerComponent('Details', () => State);
  await render(<State />);

  const details = await act(() => AppWindow.open('Details', {width: 400, height: 300}));
  await act(() => details.maximize());
  // The test's window stays as it was.
  expect(screen.getByText('maximized false, fullscreen false, active true')).toBeOnTheScreen();

  await expect(AppWindow.open('Unregistered')).rejects.toThrow(
    '"Unregistered" is no component the app registered with AppRegistry',
  );
});

function TitleBarState() {
  const {titleBar} = useWindowState();
  return <Text>{`title bar ${titleBar}`}</Text>;
}

test('has a title bar as app.json says', async () => {
  // The repository's package tests are a GNOME app's, without one.
  await render(<TitleBarState />);
  expect(screen.getByText('title bar false')).toBeOnTheScreen();
});
