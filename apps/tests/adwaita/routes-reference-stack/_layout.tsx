import {Stack} from '@react-native-gtk/router';

// A note opened directly keeps the list below it, so it has a back button.
export const unstable_settings = {anchor: 'index'};

export default function NotesLayout() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{title: 'Notes'}} />
    </Stack>
  );
}
