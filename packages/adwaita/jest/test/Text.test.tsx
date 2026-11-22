import {Text} from '@react-native-gtk/adwaita';
import {render, screen} from '@testing-library/react-native';

test("shows its variants in the desktop's fonts", async () => {
  await render(
    <>
      <Text variant="title-1">Welcome</Text>
      <Text variant="monospace">ls -l</Text>
    </>,
  );
  expect(screen.getByText('Welcome')).toBeOnTheScreen();
  expect(screen.getByText('ls -l')).toHaveStyle({fontFamily: 'Adwaita Mono'});
});
