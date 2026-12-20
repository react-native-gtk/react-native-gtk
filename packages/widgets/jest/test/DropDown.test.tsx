import {DropDown} from '@react-native-gtk/widgets';
import {render, screen, userEvent} from '@testing-library/react-native';
import {useState} from 'react';

const SORTS = [
  {value: 'name', label: 'Name'},
  {value: 'date', label: 'Date Added'},
  {value: 'size', label: 'Size'},
];

test('shows the chosen item, and chooses another from its list', async () => {
  function Library({ignore = false}) {
    const [sort, setSort] = useState('name');
    return (
      <DropDown
        accessibilityLabel="Sort By"
        items={SORTS}
        value={sort}
        onValueChange={value => (ignore ? undefined : setSort(value))}
      />
    );
  }
  await render(<Library />);
  const dropDown = screen.getByRole('combobox', {name: 'Sort By'});
  expect(dropDown).toHaveAccessibilityValue({text: 'Name'});
  expect(screen.getByText('Name')).toBeOnTheScreen();
  expect(screen.queryByRole('option')).not.toBeOnTheScreen();

  await userEvent.press(dropDown);
  expect(dropDown).toBeExpanded();
  expect(screen.getByRole('option', {name: 'Name'})).toBeSelected();
  await userEvent.press(screen.getByRole('option', {name: 'Size'}));
  expect(screen.queryByRole('option')).not.toBeOnTheScreen();
  expect(dropDown).toHaveAccessibilityValue({text: 'Size'});

  await render(<Library ignore />);
  await userEvent.press(screen.getByRole('combobox', {name: 'Sort By'}));
  await userEvent.press(screen.getByRole('option', {name: 'Size'}));
  expect(screen.getByRole('combobox', {name: 'Sort By'})).toHaveAccessibilityValue({
    text: 'Name',
  });
});

test("reports only another item, and a disabled one doesn't open", async () => {
  const onValueChange = jest.fn();
  await render(
    <DropDown
      accessibilityLabel="Sort By"
      items={SORTS}
      value="date"
      onValueChange={onValueChange}
    />,
  );
  await userEvent.press(screen.getByRole('combobox', {name: 'Sort By'}));
  await userEvent.press(screen.getByRole('option', {name: 'Date Added'}));
  expect(onValueChange).not.toHaveBeenCalled();

  await render(<DropDown accessibilityLabel="Sort By" items={SORTS} value="date" disabled />);
  expect(screen.getByRole('combobox', {name: 'Sort By'})).toBeDisabled();
  await userEvent.press(screen.getByRole('combobox', {name: 'Sort By'}));
  expect(screen.queryByRole('option')).not.toBeOnTheScreen();
});

test('is named by the chosen item without a label, and described by its tooltip, as GTK has it', async () => {
  await render(<DropDown tooltip="Sort By" items={SORTS} value="date" />);
  const dropDown = screen.getByRole('combobox', {name: 'Date Added'});
  expect(dropDown).toHaveProp('accessibilityHint', 'Sort By');
});

test('with no item of its value shows its first, and reports an error once', async () => {
  const error = jest.spyOn(console, 'error').mockImplementation(() => {});
  await render(<DropDown accessibilityLabel="Sort By" items={SORTS} value="rating" />);
  expect(screen.getByRole('combobox', {name: 'Sort By'})).toHaveAccessibilityValue({
    text: 'Name',
  });
  await screen.rerender(<DropDown accessibilityLabel="Sort By" items={SORTS} value="rating" />);
  expect(error).toHaveBeenCalledTimes(1);
  expect(error).toHaveBeenCalledWith(
    'DropDown "Sort By" has no item with the value "rating", so it shows its first',
  );
  error.mockRestore();
});
