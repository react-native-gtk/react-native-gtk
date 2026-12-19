import {Button, MenuButton, usePopover} from '@react-native-gtk/widgets';
import {render, screen, userEvent, within} from '@testing-library/react-native';
import {useState} from 'react';
import {Text} from 'react-native';

const onRename = jest.fn();
const onName = jest.fn();
const menu = [
  [
    {label: 'Rename', onSelect: onRename},
    {label: 'Delete', disabled: true, onSelect: jest.fn()},
  ],
  [
    {label: 'Show Hidden Files', checked: true, onSelect: jest.fn()},
    {label: 'Sort By', submenu: [[{label: 'Name', onSelect: onName}, {label: 'Date'}]]},
  ],
];

beforeEach(() => jest.clearAllMocks());

test('opens its menu, whose items a press chooses', async () => {
  await render(<MenuButton title="Options" menu={menu} />);
  const button = screen.getByRole('button', {name: 'Options'});
  expect(button).toBeCollapsed();
  expect(screen.queryByRole('menu')).not.toBeOnTheScreen();

  await userEvent.press(button);
  expect(button).toBeExpanded();
  expect(screen.getByRole('menu')).toBeOnTheScreen();
  expect(screen.getByRole('menuitem', {name: 'Delete'})).toBeDisabled();
  expect(screen.getByRole('checkbox', {name: 'Show Hidden Files'})).toBeChecked();

  await userEvent.press(screen.getByRole('menuitem', {name: 'Rename'}));
  expect(onRename).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('menu')).not.toBeOnTheScreen();
  expect(button).toBeCollapsed();
});

test('closes its menu when pressed again', async () => {
  await render(<MenuButton title="Options" menu={menu} />);
  await userEvent.press(screen.getByRole('button', {name: 'Options'}));
  await userEvent.press(screen.getByRole('button', {name: 'Options'}));
  expect(screen.queryByRole('menu')).not.toBeOnTheScreen();
});

test("doesn't choose a disabled item", async () => {
  await render(<MenuButton title="Options" menu={menu} />);
  await userEvent.press(screen.getByRole('button', {name: 'Options'}));
  await userEvent.press(screen.getByRole('menuitem', {name: 'Delete'}));
  expect(screen.getByRole('menu')).toBeOnTheScreen();
});

test('shows a submenu in its place, and goes back', async () => {
  await render(<MenuButton title="Options" menu={menu} />);
  await userEvent.press(screen.getByRole('button', {name: 'Options'}));
  await userEvent.press(screen.getByRole('menuitem', {name: 'Sort By'}));
  expect(screen.queryByRole('menuitem', {name: 'Rename'})).not.toBeOnTheScreen();

  await userEvent.press(screen.getByRole('menuitem', {name: 'Sort By'}));
  expect(screen.getByRole('menuitem', {name: 'Rename'})).toBeOnTheScreen();

  await userEvent.press(screen.getByRole('menuitem', {name: 'Sort By'}));
  await userEvent.press(screen.getByRole('menuitem', {name: 'Name'}));
  expect(onName).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('menu')).not.toBeOnTheScreen();
});

test("doesn't open while it's disabled", async () => {
  await render(<MenuButton title="Options" disabled menu={menu} />);
  expect(screen.getByRole('button', {name: 'Options'})).toBeDisabled();
  await userEvent.press(screen.getByRole('button', {name: 'Options'}));
  expect(screen.queryByRole('menu')).not.toBeOnTheScreen();
});

test('is named by its tooltip without a label or a title, as GTK names it', async () => {
  await render(<MenuButton iconName="open-menu-symbolic" tooltip="Main Menu" menu={menu} />);
  await userEvent.press(screen.getByRole('button', {name: 'Main Menu'}));
  expect(screen.getByRole('menu')).toBeOnTheScreen();
});

function Zoom() {
  const popover = usePopover();
  const [zoom, setZoom] = useState(100);
  return (
    <>
      <Text>{zoom}%</Text>
      <Button title="Zoom In" onPress={() => setZoom(zoom + 10)} />
      <Button title="Reset" onPress={() => popover.close()} />
    </>
  );
}

test('opens its popover, which close() closes, keeping its state', async () => {
  await render(<MenuButton title="Zoom" popover={<Zoom />} />);
  const button = screen.getByRole('button', {name: 'Zoom'});
  expect(screen.queryByRole('dialog')).not.toBeOnTheScreen();

  await userEvent.press(button);
  expect(button).toBeExpanded();
  expect(screen.getByRole('dialog', {name: 'Zoom'})).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', {name: 'Zoom In'}));
  expect(screen.getByText('110%')).toBeOnTheScreen();

  await userEvent.press(screen.getByRole('button', {name: 'Reset'}));
  expect(button).toBeCollapsed();
  expect(screen.queryByRole('dialog')).not.toBeOnTheScreen();

  await userEvent.press(button);
  expect(screen.getByText('110%')).toBeOnTheScreen();
});

test("shows a menu item's shortcut, apart from its name", async () => {
  await render(
    <MenuButton
      title="Options"
      menu={[[{label: 'New Chat', shortcut: '<Control>n'}, {label: 'Preferences'}]]}
    />,
  );
  await userEvent.press(screen.getByRole('button', {name: 'Options'}));
  expect(within(screen.getByRole('menuitem', {name: 'New Chat'})).getByText('Ctrl+N')).toBeTruthy();
  expect(screen.getByRole('menuitem', {name: 'Preferences'})).toHaveTextContent('Preferences', {
    exact: true,
  });
});
