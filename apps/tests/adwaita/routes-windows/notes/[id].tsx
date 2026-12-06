import {router, useLocalSearchParams} from '@react-native-gtk/router';
import {useEffect} from 'react';

import {RouterButton, RouterLink, RouterPage} from '../../components/RouterPage';

// Buttons at (24, 24) and (208, 24): the next note, by a relative href, and
// the active window's router's push to /other. Logs `RouterWindows: note <id>`
// as it shows.
export default function WindowsNote() {
  const {id} = useLocalSearchParams<{id: string}>();
  useEffect(() => console.log(`RouterWindows: note ${id}`), [id]);
  return (
    <RouterPage>
      <RouterLink label="Next" href={`./${Number(id) + 1}`} />
      <RouterButton label="Active Push" onPress={() => router.push('/other')} />
    </RouterPage>
  );
}
