import {SearchBar, ToggleButton} from '@react-native-gtk/widgets';
import {render, screen, userEvent} from '@testing-library/react-native';
import {useState} from 'react';

function Contacts() {
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  return (
    <>
      <ToggleButton title="Search" active={searching} onActiveChange={setSearching} />
      <SearchBar
        searchMode={searching}
        onSearchModeChange={setSearching}
        value={query}
        onChangeText={setQuery}
        placeholder="Search Contacts"
      />
    </>
  );
}

test('is a search whose entry shows while searchMode is on', async () => {
  await render(<Contacts />);
  expect(screen.getByRole('search')).toBeOnTheScreen();
  expect(screen.queryByPlaceholderText('Search Contacts')).not.toBeOnTheScreen();

  await userEvent.press(screen.getByRole('togglebutton', {name: 'Search'}));
  const entry = screen.getByPlaceholderText('Search Contacts');
  await userEvent.type(entry, 'Ada');
  expect(entry).toHaveDisplayValue('Ada');

  await userEvent.press(screen.getByRole('togglebutton', {name: 'Search'}));
  expect(screen.queryByPlaceholderText('Search Contacts')).not.toBeOnTheScreen();
});
