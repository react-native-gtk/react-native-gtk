import {Svg} from '@react-native-gtk/gtk/components';
import {HeartIcon, StarIcon} from '@react-native-gtk/icons';
import {render, screen} from '@testing-library/react-native';

test('is an image with a label, and decoration without one', async () => {
  await render(
    <>
      <HeartIcon accessibilityLabel="Liked" />
      <StarIcon />
      <Svg source="<svg/>" accessibilityLabel="Logo" />
    </>,
  );
  expect(screen.getAllByRole('img').map(image => image.props.accessibilityLabel)).toEqual([
    'Liked',
    'Logo',
  ]);
});
