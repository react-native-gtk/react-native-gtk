import {
  ToastOverlay,
  type ToastOptions,
  type ToastOverlayHandle,
  useToastOverlay,
} from '@react-native-gtk/adwaita';
import {Button} from '@react-native-gtk/gtk/components';
import {act, render, screen, userEvent} from '@testing-library/react-native';
import {useRef, useState} from 'react';

function AddToast(props: ToastOptions & {label: string}) {
  const toastOverlay = useToastOverlay();
  return <Button title={props.label} onPress={() => toastOverlay.addToast(props)} />;
}

test('shows a toast, an alert with its button, which a press dismisses', async () => {
  const onButtonPress = jest.fn();
  const onDismiss = jest.fn();
  await render(
    <ToastOverlay>
      <AddToast
        label="Delete"
        title="Note deleted"
        buttonLabel="_Undo"
        onButtonPress={onButtonPress}
        onDismiss={onDismiss}
      />
    </ToastOverlay>,
  );
  expect(screen.queryByRole('alert')).not.toBeOnTheScreen();

  await userEvent.press(screen.getByRole('button', {name: 'Delete'}));
  expect(screen.getByRole('alert', {name: 'Note deleted'})).toBeOnTheScreen();

  await userEvent.press(screen.getByRole('button', {name: 'Undo'}));
  expect(onButtonPress).toHaveBeenCalledTimes(1);
  expect(onDismiss).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('alert')).not.toBeOnTheScreen();
});

test('toasts wait their turn, but a high-priority one shows at once', async () => {
  await render(
    <ToastOverlay>
      <AddToast label="First" title="First toast" timeout={0} />
      <AddToast label="Second" title="Second toast" timeout={0} />
      <AddToast label="Urgent" title="Urgent toast" timeout={0} priority="high" />
    </ToastOverlay>,
  );
  await userEvent.press(screen.getByRole('button', {name: 'First'}));
  await userEvent.press(screen.getByRole('button', {name: 'Second'}));
  expect(screen.getByRole('alert', {name: 'First toast'})).toBeOnTheScreen();

  await userEvent.press(screen.getByRole('button', {name: 'Urgent'}));
  expect(screen.getByRole('alert', {name: 'Urgent toast'})).toBeOnTheScreen();

  await userEvent.press(screen.getByRole('button', {name: 'Dismiss'}));
  expect(screen.getByRole('alert', {name: 'First toast'})).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', {name: 'Dismiss'}));
  expect(screen.getByRole('alert', {name: 'Second toast'})).toBeOnTheScreen();
});

afterEach(() => jest.useRealTimers());

test('a toast goes after its timeout, or once dismissed', async () => {
  jest.useFakeTimers();
  const onDismiss = jest.fn();
  let dismiss = () => {};
  function Screen() {
    const toastOverlay = useToastOverlay();
    return (
      <>
        <Button title="Copy" onPress={() => toastOverlay.addToast({title: 'Copied', onDismiss})} />
        <Button
          title="Save"
          onPress={() => {
            dismiss = toastOverlay.addToast({title: 'Saved', timeout: 0, onDismiss}).dismiss;
          }}
        />
      </>
    );
  }
  await render(
    <ToastOverlay>
      <Screen />
    </ToastOverlay>,
  );
  await userEvent.press(screen.getByRole('button', {name: 'Copy'}));
  await act(() => jest.advanceTimersByTime(4900));
  expect(screen.getByRole('alert', {name: 'Copied'})).toBeOnTheScreen();
  await act(() => jest.advanceTimersByTime(100));
  expect(screen.queryByRole('alert')).not.toBeOnTheScreen();
  expect(onDismiss).toHaveBeenCalledTimes(1);

  await userEvent.press(screen.getByRole('button', {name: 'Save'}));
  await act(() => jest.advanceTimersByTime(60_000));
  expect(screen.getByRole('alert', {name: 'Saved'})).toBeOnTheScreen();
  await act(() => dismiss());
  expect(screen.queryByRole('alert')).not.toBeOnTheScreen();
  expect(onDismiss).toHaveBeenCalledTimes(2);
});

test('its toasts are dismissed as it goes', async () => {
  const onDismiss = jest.fn();
  function Screen() {
    const [shown, setShown] = useState(true);
    return (
      <>
        <Button title="Close" onPress={() => setShown(false)} />
        {shown && (
          <ToastOverlay>
            <AddToast label="Delete" title="Note deleted" onDismiss={onDismiss} />
          </ToastOverlay>
        )}
      </>
    );
  }
  await render(<Screen />);
  await userEvent.press(screen.getByRole('button', {name: 'Delete'}));
  await userEvent.press(screen.getByRole('button', {name: 'Close'}));
  expect(onDismiss).toHaveBeenCalledTimes(1);
});

test('its ref shows toasts too', async () => {
  function Screen() {
    const toastOverlay = useRef<ToastOverlayHandle>(null);
    return (
      <ToastOverlay ref={toastOverlay}>
        <Button
          title="Send"
          onPress={() => toastOverlay.current?.addToast({title: 'Message sent'})}
        />
      </ToastOverlay>
    );
  }
  await render(<Screen />);
  await userEvent.press(screen.getByRole('button', {name: 'Send'}));
  expect(screen.getByRole('alert', {name: 'Message sent'})).toBeOnTheScreen();
});

test('useToastOverlay() outside a ToastOverlay throws', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  await expect(render(<AddToast label="Delete" title="Note deleted" />)).rejects.toThrow(
    'useToastOverlay() is for what a ToastOverlay holds',
  );
  jest.mocked(console.error).mockRestore();
});
