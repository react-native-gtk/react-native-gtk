import {TitleBar} from '@react-native-gtk/gtk/components';
import {render, screen} from '@testing-library/react-native';
import {Text} from 'react-native';

test('takes no place among what a screen shows', async () => {
  await render(
    <>
      <TitleBar hidden />
      <Text>Now Playing</Text>
    </>,
  );
  expect(screen.getByText('Now Playing')).toBeOnTheScreen();
  expect(screen.toJSON()).toMatchObject({type: 'Text'});
});
