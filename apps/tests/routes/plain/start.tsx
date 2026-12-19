import {Redirect} from '@react-native-gtk/router';

export default function Start() {
  return <Redirect href="/other?from=start" />;
}
