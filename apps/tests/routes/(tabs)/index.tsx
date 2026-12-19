import {Link} from '@react-native-gtk/router';
import {StyleSheet} from 'react-native';

import {RouterLink, RouterPage} from '../../components/RouterPage';

// Links, at (24, 70), (208, 70), (392, 70), (576, 70), then (24, 134),
// (208, 134), (392, 134), (576, 134), and a text link at (24, 198).
export default function Home() {
  return (
    <RouterPage>
      <RouterLink label="Note 1" href="/notes/1" />
      <RouterLink
        label="Note 2, tagged"
        href={{pathname: '/notes/[id]', params: {id: 2, tag: 'work'}}}
      />
      <RouterLink label="Docs" href="/docs/guides/first?tag=a&tag=b" />
      <RouterLink label="Settings" href="/settings" />
      <RouterLink label="Hidden tab" href="/about" />
      <RouterLink label="Missing" href="/missing/page" />
      <RouterLink label="Redirect" href="/redirect" />
      <RouterLink label="Slot" href="/slot" />
      <Link href="/notes/7" style={styles.link}>
        Text link
      </Link>
    </RouterPage>
  );
}

const styles = StyleSheet.create({
  link: {width: 160, height: 40, fontSize: 15, color: '#1c71d8'},
});
