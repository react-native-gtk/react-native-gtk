import {Stack} from '@react-native-gtk/router';

export default function RootLayout() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{title: 'HelloWorld'}} />
      <Stack.Screen name="details" options={{title: 'Details'}} />
    </Stack>
  );
}
