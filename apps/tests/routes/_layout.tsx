import {Stack} from '@react-native-gtk/router';

export default function RootLayout() {
  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{headerShown: false}} />
      <Stack.Screen name="slot" options={{title: 'Slot'}} />
    </Stack>
  );
}
