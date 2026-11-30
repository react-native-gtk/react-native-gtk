import {Avatar, Spinner, StatusPage, ToggleGroup} from '@react-native-gtk/adwaita';
import {Button} from '@react-native-gtk/gtk/components';
import {AppGridIcon} from '@react-native-gtk/icons';
import {render, screen, userEvent} from '@testing-library/react-native';
import {useState} from 'react';

test('an avatar is an image of who it shows', async () => {
  await render(<Avatar text="Ada Lovelace" showInitials />);
  expect(screen.getByRole('img', {name: 'Avatar of Ada Lovelace'})).toBeOnTheScreen();
});

test('a spinner is busy', async () => {
  await render(<Spinner />);
  expect(screen.getByRole('progressbar')).toBeBusy();
});

test('a status page shows its title, description and what it holds', async () => {
  await render(
    <StatusPage title="No Chats" description="Chats you join show here">
      <Button title="Start a Chat" />
    </StatusPage>,
  );
  expect(screen.getByText('No Chats')).toBeOnTheScreen();
  expect(screen.getByText('Chats you join show here')).toBeOnTheScreen();
  expect(screen.getByRole('button', {name: 'Start a Chat'})).toBeOnTheScreen();
});

test("a toggle group's toggles are radios, which a press makes active", async () => {
  function View() {
    const [active, setActive] = useState('list');
    return (
      <ToggleGroup
        active={active}
        onActiveChange={setActive}
        toggles={[
          {name: 'list', label: 'List'},
          {name: 'grid', icon: AppGridIcon, tooltip: 'Grid'},
          {name: 'table', label: 'Table', disabled: true},
        ]}
      />
    );
  }
  await render(<View />);
  expect(screen.getByRole('radio', {name: 'List'})).toBeChecked();
  expect(screen.getByRole('radio', {name: 'Table'})).toBeDisabled();

  await userEvent.press(screen.getByRole('radio', {name: 'Grid'}));
  expect(screen.getByRole('radio', {name: 'Grid'})).toBeChecked();
  expect(screen.getByRole('radio', {name: 'List'})).not.toBeChecked();

  await userEvent.press(screen.getByRole('radio', {name: 'Table'}));
  expect(screen.getByRole('radio', {name: 'Grid'})).toBeChecked();
});
