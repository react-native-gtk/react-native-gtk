import {Text} from '@react-native-gtk/adwaita';
import {Sidebar, useLocalSearchParams} from '@react-native-gtk/router';
import {useMemo} from 'react';

import {RouterPage} from '../../components/RouterPage';

// A chat, whose header bar shows its name in bold in place of its title.
export default function Chat() {
  const {id} = useLocalSearchParams<{id: string}>();
  const options = useMemo(
    () => ({title: id, headerTitle: () => <Text variant="heading">Chat with {id}</Text>}),
    [id],
  );
  return (
    <RouterPage>
      <Sidebar.Screen options={options} />
    </RouterPage>
  );
}
