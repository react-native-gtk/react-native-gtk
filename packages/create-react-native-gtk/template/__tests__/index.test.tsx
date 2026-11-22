import {render, screen, userEvent} from '@testing-library/react-native';
import Home from '../app/index';

test('greets the name typed', async () => {
  const user = userEvent.setup();
  await render(<Home />);
  expect(screen.getByText('Hello, world!')).toBeOnTheScreen();

  await user.type(screen.getByLabelText('Your name'), 'Ada');
  expect(screen.getByText('Hello, Ada!')).toBeOnTheScreen();
  expect(screen.getByRole('button', {name: 'Open details'})).toBeEnabled();
});
