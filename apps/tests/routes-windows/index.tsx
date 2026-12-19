import {router, useRouter} from '@react-native-gtk/router';

import {RouterButton, RouterPage} from '../components/RouterPage';

// Buttons at (24, 24) and (208, 24): opening the first note in a window of
// its own, 400 by 360, and the active window's router's push to /other.
export default function WindowsHome() {
  const windowRouter = useRouter();
  return (
    <RouterPage>
      <RouterButton
        label="Open Note"
        onPress={() =>
          windowRouter.openWindow('/notes/1', {title: 'Note', width: 400, height: 360})
        }
      />
      <RouterButton label="Active Push" onPress={() => router.push('/other')} />
    </RouterPage>
  );
}
