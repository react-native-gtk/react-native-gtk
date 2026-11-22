import {Link} from '@react-native-gtk/router';
import {Text} from 'react-native';

export default function Home() {
  return (
    <Link href="/notes/1?sort=date">
      <Text>Open the first note</Text>
    </Link>
  );
}
