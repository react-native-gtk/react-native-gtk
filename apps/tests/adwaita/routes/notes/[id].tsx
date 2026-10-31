import {
  Stack,
  useLocalSearchParams,
  useRouter,
} from '@react-native-gtk/router';

import {RouterButton, RouterLink, RouterPage} from '../../screens/RouterPage';

// Sets its own title. Buttons at (24, 70), (208, 70), (392, 70), (576, 70), then
// (24, 134), (208, 134), (392, 134), (576, 134): the next note, pushed; the next
// note, navigated to; note 1, navigated to; note 9 replacing this; a relative
// link to note 5; back; a param set; back to the first page.
export default function Note() {
  const {id} = useLocalSearchParams<{id: string}>();
  const router = useRouter();
  const next = Number(id) + 1;
  return (
    <RouterPage>
      <Stack.Screen options={{title: `Note ${id}`}} />
      <RouterLink label="Push next" href={`/notes/${next}`} push />
      <RouterLink label="Navigate next" href={`/notes/${next}`} />
      <RouterLink label="Note 1" href="/notes/1" />
      <RouterLink label="Replace" href="/notes/9" replace />
      <RouterLink label="Relative" href="./5" />
      <RouterButton label="Back" onPress={() => router.back()} />
      <RouterButton
        label="Set param"
        onPress={() => router.setParams({tag: 'set'})}
      />
      <RouterButton label="Dismiss all" onPress={() => router.dismissAll()} />
    </RouterPage>
  );
}
