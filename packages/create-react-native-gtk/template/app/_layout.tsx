import {Stack} from '@react-native-gtk/router';
import {displayName} from '../app.json';

export default function RootLayout() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{title: displayName}} />
      <Stack.Screen name="details" options={{title: 'Details'}} />
    </Stack>
  );
}
