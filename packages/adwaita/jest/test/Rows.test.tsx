import {ActionRow, BoxedList, ComboRow, SwitchRow} from '@react-native-gtk/adwaita';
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

const SORTS = [
  {value: 'name', label: 'Name'},
  {value: 'date', label: 'Date Added'},
  {value: 'size', label: 'Size'},
];

test('a combo row shows the chosen item, and chooses another from its list', async () => {
  function Library({ignore = false}) {
    const [sort, setSort] = useState('name');
    return (
      <ComboRow
        title="Sort By"
        items={SORTS}
        value={sort}
        onValueChange={value => (ignore ? undefined : setSort(value))}
      />
    );
  }
  await render(<Library />);
  const row = screen.getByRole('combobox', {name: 'Sort By'});
  expect(row).toHaveAccessibilityValue({text: 'Name'});
  expect(screen.queryByRole('option')).not.toBeOnTheScreen();

  await userEvent.press(row);
  expect(row).toBeExpanded();
  expect(screen.getByRole('option', {name: 'Name'})).toBeSelected();
  await userEvent.press(screen.getByRole('option', {name: 'Size'}));
  expect(screen.queryByRole('option')).not.toBeOnTheScreen();
  expect(row).toHaveAccessibilityValue({text: 'Size'});

  await render(<Library ignore />);
  await userEvent.press(screen.getByRole('combobox', {name: 'Sort By'}));
  await userEvent.press(screen.getByRole('option', {name: 'Size'}));
  expect(screen.getByRole('combobox', {name: 'Sort By'})).toHaveAccessibilityValue({text: 'Name'});
});

test("a combo row reports only another item, and a disabled one doesn't open", async () => {
  const onValueChange = jest.fn();
  await render(
    <ComboRow title="Sort By" items={SORTS} value="date" onValueChange={onValueChange} />,
  );
  await userEvent.press(screen.getByRole('combobox', {name: 'Sort By'}));
  await userEvent.press(screen.getByRole('option', {name: 'Date Added'}));
  expect(onValueChange).not.toHaveBeenCalled();

  await render(<ComboRow title="Sort By" items={SORTS} value="date" disabled />);
  expect(screen.getByRole('combobox', {name: 'Sort By'})).toBeDisabled();
  await userEvent.press(screen.getByRole('combobox', {name: 'Sort By'}));
  expect(screen.queryByRole('option')).not.toBeOnTheScreen();
});

test('a combo row with no item of its value shows its first, and warns once', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  await render(<ComboRow title="Sort By" items={SORTS} value="rating" />);
  expect(screen.getByRole('combobox', {name: 'Sort By'})).toHaveAccessibilityValue({text: 'Name'});
  await screen.rerender(<ComboRow title="Sort By" items={SORTS} value="rating" />);
  expect(warn).toHaveBeenCalledTimes(1);
  expect(warn).toHaveBeenCalledWith(
    'ComboRow "Sort By" has no item with the value "rating", so it shows its first',
  );
  warn.mockRestore();
});

test('a combo row can show its choice as its subtitle', async () => {
  await render(<ComboRow title="Sort By" items={SORTS} value="size" useSubtitle />);
  expect(screen.getByText('Size')).toBeOnTheScreen();
});

test('a combo row with search keeps the items whose labels start with what a person types', async () => {
  const onValueChange = jest.fn();
  await render(
    <ComboRow
      title="Sort By"
      items={SORTS}
      value="name"
      onValueChange={onValueChange}
      enableSearch
    />,
  );
  await userEvent.press(screen.getByRole('combobox', {name: 'Sort By'}));
  await userEvent.type(screen.getByRole('searchbox', {name: 'Search'}), 'da');
  expect(screen.getAllByRole('option')).toHaveLength(1);
  await userEvent.press(screen.getByRole('option', {name: 'Date Added'}));
  expect(onValueChange).toHaveBeenCalledWith('date');
});
