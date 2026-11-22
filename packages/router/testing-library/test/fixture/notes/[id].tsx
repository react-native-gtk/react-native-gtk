import {useLocalSearchParams} from '@react-native-gtk/router';
import {Text} from 'react-native';

export default function Note() {
  const {id} = useLocalSearchParams<{id: string}>();
  return <Text>Note {id}</Text>;
}
