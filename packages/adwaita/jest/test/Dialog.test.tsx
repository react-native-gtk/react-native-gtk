import {Dialog, HeaderBar, ToolbarView} from '@react-native-gtk/adwaita';
import {fireEvent, render, screen, userEvent} from '@testing-library/react-native';
import {useState} from 'react';
import {Text} from 'react-native';

const onDismiss = jest.fn();

function Screen() {
  const [open, setOpen] = useState(true);
  return (
    <Dialog
      title="Preferences"
      visible={open}
      onRequestClose={() => setOpen(false)}
      onDismiss={onDismiss}>
      <ToolbarView topBar={<HeaderBar />}>
        <Text>Dark style</Text>
      </ToolbarView>
    </Dialog>
  );
}

beforeEach(() => onDismiss.mockClear());

test("is a dialog named by its title, which its header bar's close button closes", async () => {
  await render(<Screen />);
  expect(screen.getByRole('dialog', {name: 'Preferences'})).toBeOnTheScreen();
  expect(screen.getByText('Preferences')).toBeOnTheScreen();
  expect(screen.getByText('Dark style')).toBeOnTheScreen();

  await userEvent.press(screen.getByRole('button', {name: 'Close'}));
  expect(screen.queryByRole('dialog')).not.toBeOnTheScreen();
  expect(screen.queryByText('Dark style')).not.toBeOnTheScreen();
  expect(onDismiss).toHaveBeenCalledTimes(1);
});

test('Escape asks to close it', async () => {
  await render(<Screen />);
  await fireEvent(screen.getByRole('dialog'), 'accessibilityEscape');
  expect(screen.queryByRole('dialog')).not.toBeOnTheScreen();
});
