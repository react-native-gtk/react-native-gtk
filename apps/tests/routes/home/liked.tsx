import {StatusPage} from '@react-native-gtk/widgets';
import {HeartIcon} from '@react-native-gtk/icons';

export default function Liked() {
  return <StatusPage icon={HeartIcon} title="Liked Songs" />;
}
