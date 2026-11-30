import {AppWindow, useWindowState} from '@react-native-gtk/gtk/components';
import {act, render, screen} from '@testing-library/react-native';
import {Text} from 'react-native';

function State() {
  const {maximized, fullscreen, active} = useWindowState();
  return <Text>{`maximized ${maximized}, fullscreen ${fullscreen}, active ${active}`}</Text>;
}

test('follows the window as the app changes it', async () => {
  await render(<State />);
  expect(screen.getByText('maximized false, fullscreen false, active true')).toBeOnTheScreen();

  await act(() => AppWindow.maximize());
  expect(screen.getByText('maximized true, fullscreen false, active true')).toBeOnTheScreen();
  await act(() => AppWindow.setFullscreen(true));
  expect(screen.getByText('maximized true, fullscreen true, active true')).toBeOnTheScreen();
});

test('starts each test with the window as it opens', async () => {
  await render(<State />);
  expect(screen.getByText('maximized false, fullscreen false, active true')).toBeOnTheScreen();
});
