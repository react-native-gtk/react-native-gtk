/**
 * @jest-environment-options {"windowTitleBar": true}
 */
import {useWindowState} from '@react-native-gtk/gtk';
import {Dialog, HeaderBar, ToolbarView} from '@react-native-gtk/widgets';
import {render, renderHook, screen} from '@testing-library/react-native';
import {Text} from 'react-native';

// In a window with a title bar of its own, as app.json's gtk.window.titleBar
// gives it, which this file's environment says.
let error: jest.SpyInstance;

beforeEach(() => {
  error = jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => error.mockRestore());

test('the window has a title bar, as app.json says', async () => {
  const {result} = await renderHook(() => useWindowState());
  expect(result.current.titleBar).toBe(true);
});

test('reports a header bar under the window’s title bar, which shows two', async () => {
  await render(
    <ToolbarView topBar={<HeaderBar title="Notes" />}>
      <Text>Groceries</Text>
    </ToolbarView>,
  );
  expect(screen.getByText('Notes')).toBeOnTheScreen();
  expect(error).toHaveBeenCalledWith(expect.stringContaining('"titleBar": false'));
});

test('a header bar in a dialog, which has its own title, reports nothing', async () => {
  await render(
    <Dialog title="Preferences">
      <ToolbarView topBar={<HeaderBar />}>
        <Text>Dark style</Text>
      </ToolbarView>
    </Dialog>,
  );
  expect(screen.getByRole('dialog', {name: 'Preferences'})).toBeOnTheScreen();
  expect(error).not.toHaveBeenCalled();
});
