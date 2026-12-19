import {renderRouter, screen, userEvent} from '@react-native-gtk/router/testing-library';

test('welcomes, and opens the details', async () => {
  const user = userEvent.setup();
  await renderRouter('./app');
  expect(screen).toHavePathname('/');
  expect(screen.getByText('Welcome')).toBeOnTheScreen();

  await user.press(screen.getByRole('button', {name: 'Open Details'}));
  expect(screen).toHavePathname('/details');
  expect(screen.getByText(/each file in app\/ is a screen/)).toBeOnTheScreen();
});
