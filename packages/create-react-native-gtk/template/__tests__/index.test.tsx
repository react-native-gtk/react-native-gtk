import {renderRouter, screen, userEvent} from '@react-native-gtk/router/testing-library';

test('greets the name typed, and opens the details', async () => {
  const user = userEvent.setup();
  await renderRouter('./app');
  expect(screen).toHavePathname('/');

  await user.type(screen.getByLabelText('Your name'), 'Ada');
  expect(screen.getByText('Hello, Ada!')).toBeOnTheScreen();

  await user.press(screen.getByRole('button', {name: 'Open details'}));
  expect(screen).toHavePathname('/details');
  expect(screen.getByText(/native libadwaita page/)).toBeOnTheScreen();
});
