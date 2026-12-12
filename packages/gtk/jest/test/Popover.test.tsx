import {Button, Popover, usePopover} from '@react-native-gtk/gtk/components';
import {render, screen, userEvent} from '@testing-library/react-native';
import {useState} from 'react';
import {Pressable, Text} from 'react-native';

function Colors({onChoose}: {onChoose: (color: string) => void}) {
  const popover = usePopover();
  return ['Blue', 'Green'].map(color => (
    <Button
      key={color}
      title={color}
      onPress={() => {
        onChoose(color);
        popover.close();
      }}
    />
  ));
}

function Swatch({onRequestClose}: {onRequestClose?: () => void}) {
  const [color, setColor] = useState('Blue');
  const [choosing, setChoosing] = useState(false);
  return (
    <Popover
      visible={choosing}
      onRequestClose={() => {
        onRequestClose?.();
        setChoosing(false);
      }}
      content={<Colors onChoose={setColor} />}>
      <Pressable accessibilityRole="button" onPress={() => setChoosing(true)}>
        <Text>Color: {color}</Text>
      </Pressable>
    </Popover>
  );
}

test('shows its content while visible, and close() asks to close it', async () => {
  const onRequestClose = jest.fn();
  await render(<Swatch onRequestClose={onRequestClose} />);
  expect(screen.queryByRole('dialog')).not.toBeOnTheScreen();

  await userEvent.press(screen.getByRole('button', {name: 'Color: Blue'}));
  expect(screen.getByRole('dialog')).toBeOnTheScreen();

  await userEvent.press(screen.getByRole('button', {name: 'Green'}));
  expect(onRequestClose).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('dialog')).not.toBeOnTheScreen();
  expect(screen.getByText('Color: Green')).toBeOnTheScreen();
});

test('stays open while visible', async () => {
  const onRequestClose = jest.fn();
  await render(
    <Popover visible onRequestClose={onRequestClose} content={<Colors onChoose={jest.fn()} />}>
      <Text>Swatch</Text>
    </Popover>,
  );
  await userEvent.press(screen.getByRole('button', {name: 'Blue'}));
  expect(onRequestClose).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('dialog')).toBeOnTheScreen();
});

test('usePopover() is for what a popover shows', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  await expect(render(<Colors onChoose={jest.fn()} />)).rejects.toThrow(/usePopover\(\)/);
});
