import {PreferencesGroup, PreferencesPage, SwitchRow, ToggleGroup} from '@react-native-gtk/adwaita';
import {Button, ListBoxRow} from '@react-native-gtk/gtk/components';
import {render, screen, userEvent, within} from '@testing-library/react-native';
import {Text} from 'react-native';

test('a preferences group is named by its title, and lists its rows', async () => {
  await render(
    <PreferencesPage description="Settings for this device">
      <PreferencesGroup
        title="Notifications"
        description="How new messages show"
        headerSuffix={<Button title="Reset" />}>
        <SwitchRow title="Show Banners" value />
        <SwitchRow title="Play a Sound" value={false} />
      </PreferencesGroup>
    </PreferencesPage>,
  );
  expect(screen.getByText('Settings for this device')).toBeOnTheScreen();
  const group = screen.getByRole('group', {name: 'Notifications'});
  expect(within(group).getByText('How new messages show')).toBeOnTheScreen();
  expect(within(group).getByRole('button', {name: 'Reset'})).toBeOnTheScreen();
  const list = within(group).getByRole('list');
  expect(within(list).getByRole('switch', {name: 'Show Banners'})).toBeChecked();
  expect(within(list).getByRole('switch', {name: 'Play a Sound'})).not.toBeChecked();
});

test("a group's rows activate, and none is selected", async () => {
  const onActivate = jest.fn();
  const onSelect = jest.fn();
  await render(
    <PreferencesGroup title="Storage">
      <ListBoxRow onActivate={onActivate} onSelect={onSelect}>
        <Text>Clear Cache</Text>
      </ListBoxRow>
    </PreferencesGroup>,
  );
  await userEvent.press(screen.getByRole('listitem'));
  expect(onActivate).toHaveBeenCalledTimes(1);
  expect(onSelect).not.toHaveBeenCalled();
});

test('a group shows its footer below its rows, with no list without rows', async () => {
  await render(
    <PreferencesGroup
      title="Style"
      footer={<ToggleGroup active="light" toggles={[{name: 'light', label: 'Light'}]} />}
    />,
  );
  const group = screen.getByRole('group', {name: 'Style'});
  expect(within(group).getByRole('radio', {name: 'Light'})).toBeChecked();
  expect(within(group).queryByRole('list')).not.toBeOnTheScreen();
});
