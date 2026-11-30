import {ListBox, ListBoxFlatList, ListBoxRow} from '@react-native-gtk/gtk/components';
import {render, screen, userEvent} from '@testing-library/react-native';
import {useState} from 'react';
import {Text} from 'react-native';

test('is a list, whose rows a press selects, then activates', async () => {
  const onSelect = jest.fn();
  const onActivate = jest.fn();
  await render(
    <ListBox>
      <ListBoxRow selected>
        <Text>Inbox</Text>
      </ListBoxRow>
      <ListBoxRow onSelect={onSelect} onActivate={onActivate}>
        <Text>Sent</Text>
      </ListBoxRow>
    </ListBox>,
  );
  expect(screen.getByRole('list')).toBeOnTheScreen();
  expect(screen.getByRole('listitem', {name: 'Inbox'})).toBeSelected();
  expect(screen.getByRole('listitem', {name: 'Sent'})).not.toBeSelected();

  await userEvent.press(screen.getByText('Sent'));
  expect(onSelect).toHaveBeenCalledTimes(1);
  expect(onActivate).toHaveBeenCalledTimes(1);
});

test("doesn't select a row a list doesn't let a person select", async () => {
  const onSelect = jest.fn();
  const onActivate = jest.fn();
  await render(
    <ListBox selectionMode="none">
      <ListBoxRow onSelect={onSelect} onActivate={onActivate}>
        <Text>Sent</Text>
      </ListBoxRow>
    </ListBox>,
  );
  await userEvent.press(screen.getByText('Sent'));
  expect(onSelect).not.toHaveBeenCalled();
  expect(onActivate).toHaveBeenCalledTimes(1);
});

test("doesn't select a selected row again", async () => {
  const onSelect = jest.fn();
  await render(
    <ListBox>
      <ListBoxRow selected onSelect={onSelect} activatable={false}>
        <Text>Inbox</Text>
      </ListBoxRow>
    </ListBox>,
  );
  await userEvent.press(screen.getByText('Inbox'));
  expect(onSelect).not.toHaveBeenCalled();
});

test("selects a ListBoxFlatList's items", async () => {
  function Folders() {
    const [selectedKey, setSelectedKey] = useState<string | null>('inbox');
    return (
      <ListBoxFlatList
        data={['inbox', 'sent', 'drafts']}
        keyExtractor={item => item}
        renderItem={({item}) => <Text>{item}</Text>}
        selectedKey={selectedKey}
        onSelect={selected => setSelectedKey(selected?.key ?? null)}
      />
    );
  }
  await render(<Folders />);
  expect(screen.getByRole('listitem', {name: 'inbox'})).toBeSelected();

  await userEvent.press(screen.getByText('drafts'));
  expect(screen.getByRole('listitem', {name: 'drafts'})).toBeSelected();
  expect(screen.getByRole('listitem', {name: 'inbox'})).not.toBeSelected();
});
