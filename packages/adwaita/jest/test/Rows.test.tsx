import {ActionRow, BoxedList, SwitchRow} from '@react-native-gtk/adwaita';
import {Button} from '@react-native-gtk/gtk/components';
import {render, screen, userEvent} from '@testing-library/react-native';
import {useState} from 'react';

test('an action row is named by its title, and a press activates it', async () => {
  const onActivate = jest.fn();
  await render(
    <BoxedList>
      <ActionRow title="Phone Number" subtitle="+1 555 0123" suffix={<Button title="Copy" />} />
      <ActionRow title="Blocked Users" onActivate={onActivate} />
    </BoxedList>,
  );
  expect(screen.getByRole('listitem', {name: 'Phone Number'})).toBeOnTheScreen();
  expect(screen.getByText('+1 555 0123')).toBeOnTheScreen();
  expect(screen.getByRole('button', {name: 'Copy'})).toBeOnTheScreen();

  await userEvent.press(screen.getByRole('listitem', {name: 'Blocked Users'}));
  expect(onActivate).toHaveBeenCalledTimes(1);
});

test('a switch row toggles, as its value says', async () => {
  function Settings({ignore = false}) {
    const [on, setOn] = useState(false);
    return (
      <SwitchRow
        title="Show Notifications"
        value={on}
        onValueChange={value => (ignore ? undefined : setOn(value))}
      />
    );
  }
  await render(<Settings />);
  const row = screen.getByRole('switch', {name: 'Show Notifications'});
  expect(row).not.toBeChecked();
  await userEvent.press(row);
  expect(row).toBeChecked();

  await render(<Settings ignore />);
  await userEvent.press(screen.getByRole('switch', {name: 'Show Notifications'}));
  expect(screen.getByRole('switch', {name: 'Show Notifications'})).not.toBeChecked();
});

test("a disabled switch row doesn't toggle", async () => {
  const onValueChange = jest.fn();
  await render(<SwitchRow title="Message Previews" disabled onValueChange={onValueChange} />);
  expect(screen.getByRole('switch', {name: 'Message Previews'})).toBeDisabled();
  await userEvent.press(screen.getByRole('switch', {name: 'Message Previews'}));
  expect(onValueChange).not.toHaveBeenCalled();
});
