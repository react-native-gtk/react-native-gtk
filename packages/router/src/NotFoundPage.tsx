import {useNavigation} from '@react-navigation/native';
import {useLayoutEffect} from 'react';
import {PlatformColor, StyleSheet, Text, View} from 'react-native';

import {usePathname} from './hooks';

const TITLE = 'Page not found';

// What shows for what matches no route, without a +not-found file.
export function NotFoundPage() {
  const navigation = useNavigation();
  useLayoutEffect(() => {
    navigation.setOptions({title: TITLE});
  }, [navigation]);
  const pathname = usePathname();
  return (
    <View style={styles.page}>
      <Text style={styles.title}>{TITLE}</Text>
      <Text style={styles.path}>{pathname}</Text>
    </View>
  );
}

const color = PlatformColor('window-fg-color');

const styles = StyleSheet.create({
  page: {flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8},
  title: {color, fontSize: 20, fontWeight: 'bold'},
  path: {color},
});
