import {ToggleButton} from '@react-native-gtk/widgets';
import {LoupeIcon} from '@react-native-gtk/icons';
import {fireEvent, render, screen, userEvent} from '@testing-library/react-native';
import {useState} from 'react';

// React Native describes a toggle button that's on as checked, which
// toBeChecked takes only for check boxes, radio buttons and switches.
const on = expect.objectContaining({checked: true});
const off = expect.objectContaining({checked: false});

test('is a toggle button named by its title, which a press toggles as active says', async () => {
  function Formatting({ignore = false}) {
    const [bold, setBold] = useState(false);
    return (
      <ToggleButton
        title="Bold"
        active={bold}
        onActiveChange={active => (ignore ? undefined : setBold(active))}
      />
    );
  }
  await render(<Formatting />);
  const button = screen.getByRole('togglebutton', {name: 'Bold'});
  expect(button).toBeEnabled();
  expect(button).toHaveProp('accessibilityState', off);

  await userEvent.press(button);
  expect(button).toHaveProp('accessibilityState', on);
  await fireEvent.press(screen.getByText('Bold'));
  expect(button).toHaveProp('accessibilityState', off);

  await render(<Formatting ignore />);
  await userEvent.press(screen.getByRole('togglebutton', {name: 'Bold'}));
  expect(screen.getByRole('togglebutton', {name: 'Bold'})).toHaveProp('accessibilityState', off);
});

test("doesn't toggle while it's disabled", async () => {
  const onActiveChange = jest.fn();
  await render(<ToggleButton title="Bold" active disabled onActiveChange={onActiveChange} />);
  const button = screen.getByRole('togglebutton', {name: 'Bold'});
  expect(button).toBeDisabled();
  expect(button).toHaveProp('accessibilityState', on);

  await userEvent.press(button);
  expect(onActiveChange).not.toHaveBeenCalled();
});

test('is named by its tooltip without a label or a title, as GTK names it', async () => {
  await render(<ToggleButton icon={LoupeIcon} tooltip="Search" />);
  expect(screen.getByRole('togglebutton', {name: 'Search'})).toBeOnTheScreen();
});
