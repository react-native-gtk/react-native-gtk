import {Button} from '@react-native-gtk/gtk/components';
import {Stack} from '@react-native-gtk/router';

import {repair} from './note';

// A stack whose header has a Repair button, at the header's end, which makes
// the note page render.
export default function ErrorsLayout() {
  return <Stack screenOptions={{headerRight: () => <Button title="Repair" onPress={repair} />}} />;
}
