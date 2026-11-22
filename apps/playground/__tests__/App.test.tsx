import {render, screen, userEvent} from '@testing-library/react-native';

import App from '../App';
import {SECTIONS} from '../Sections';

test('shows each section the sidebar picks', async () => {
  await render(<App />);
  for (const section of SECTIONS) {
    await userEvent.press(screen.getByRole('listitem', {name: section.name}));
    expect(screen.getByRole('listitem', {name: section.name})).toBeSelected();
    expect(screen.getByRole('tabpanel', {name: section.name})).toBeOnTheScreen();
  }
});
