import {
  Avatar,
  Banner,
  Button,
  Card,
  ProgressBar,
  StatusPage,
  Text,
  ToggleGroup,
  ToolbarView,
} from '@react-native-gtk/widgets';
import {AppGridIcon} from '@react-native-gtk/icons';
import {fireEvent, render, screen, userEvent} from '@testing-library/react-native';
import {useState} from 'react';

test('an avatar is an image of who it shows', async () => {
  await render(<Avatar text="Ada Lovelace" showInitials />);
  expect(screen.getByRole('img', {name: 'Avatar of Ada Lovelace'})).toBeOnTheScreen();
});

test('a progress bar has its progress as its value, from 0 to 1, and shows its text', async () => {
  await render(
    <>
      <ProgressBar progress={0.3} text="3 of 10 files" accessibilityLabel="Copying" />
      <ProgressBar progress={2} />
    </>,
  );
  const [copying, done] = screen.getAllByRole('progressbar');
  expect(copying).toHaveAccessibleName('Copying');
  expect(copying).toHaveAccessibilityValue({min: 0, max: 1, now: 0.3});
  expect(screen.getByText('3 of 10 files')).toBeOnTheScreen();
  expect(done).toHaveAccessibilityValue({now: 1});
});

test("a banner shows its title and a button, which a press presses, while it's revealed", async () => {
  const onButtonPress = jest.fn();
  function Inbox() {
    const [online, setOnline] = useState(false);
    return (
      <Banner
        title="Offline"
        buttonLabel="Reconnect"
        onButtonPress={() => {
          onButtonPress();
          setOnline(true);
        }}
        revealed={!online}
      />
    );
  }
  await render(<Inbox />);
  expect(screen.getByText('Offline')).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', {name: 'Reconnect'}));
  expect(onButtonPress).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Offline')).not.toBeOnTheScreen();
  expect(screen.queryByRole('button')).not.toBeOnTheScreen();
});

test('a banner without a button label has no button', async () => {
  await render(<Banner title="Showing results from cache" />);
  expect(screen.getByText('Showing results from cache')).toBeOnTheScreen();
  expect(screen.queryByRole('button')).not.toBeOnTheScreen();
});

test('a card shows what it holds', async () => {
  await render(
    <Card>
      <Text>Morning Run</Text>
    </Card>,
  );
  expect(screen.getByText('Morning Run')).toBeOnTheScreen();
  expect(screen.queryByRole('button')).not.toBeOnTheScreen();
});

test('a card with onPress is a button, named by what it holds, which a press presses', async () => {
  const onPress = jest.fn();
  await render(
    <Card onPress={onPress}>
      <Text>Holidays</Text>
    </Card>,
  );
  await userEvent.press(screen.getByRole('button', {name: 'Holidays'}));
  expect(onPress).toHaveBeenCalledTimes(1);
});

test('a card with onPress still calls its own focus handlers', async () => {
  const onFocus = jest.fn();
  const onBlur = jest.fn();
  await render(
    <Card onPress={() => {}} onFocus={onFocus} onBlur={onBlur}>
      <Text>Holidays</Text>
    </Card>,
  );
  await fireEvent(screen.getByRole('button', {name: 'Holidays'}), 'focus');
  await fireEvent(screen.getByRole('button', {name: 'Holidays'}), 'blur');
  expect(onFocus).toHaveBeenCalledTimes(1);
  expect(onBlur).toHaveBeenCalledTimes(1);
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

test('a toolbar view shows its bars while they are revealed, and its content always', async () => {
  function Viewer({revealed}: {revealed: boolean}) {
    return (
      <ToolbarView
        topBar={<Text>Photos</Text>}
        bottomBar={<Text>3 of 12</Text>}
        revealTopBars={revealed}
        revealBottomBars={revealed}>
        <Text>Beach</Text>
      </ToolbarView>
    );
  }
  const {rerender} = await render(<Viewer revealed />);
  expect(screen.getByText('Photos')).toBeOnTheScreen();
  expect(screen.getByText('3 of 12')).toBeOnTheScreen();
  await rerender(<Viewer revealed={false} />);
  expect(screen.queryByText('Photos')).not.toBeOnTheScreen();
  expect(screen.queryByText('3 of 12')).not.toBeOnTheScreen();
  expect(screen.getByText('Beach')).toBeOnTheScreen();
});
