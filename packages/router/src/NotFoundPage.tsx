import {useNavigation} from '@react-navigation/native';
import {useLayoutEffect} from 'react';
import {StyleSheet, Text, useColorScheme, View} from 'react-native';

import {usePathname} from './hooks';

const TITLE = 'Page not found';

// What shows for what matches no route, without a +not-found file.
export function NotFoundPage() {
  const navigation = useNavigation();
  useLayoutEffect(() => {
    navigation.setOptions({title: TITLE});
  }, [navigation]);
  const pathname = usePathname();
  const color = useColorScheme() === 'dark' ? '#ffffff' : '#000000';
  return (
    <View style={styles.page}>
      <Text style={[styles.title, {color}]}>{TITLE}</Text>
      <Text style={{color}}>{pathname}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8},
  title: {fontSize: 20, fontWeight: 'bold'},
});
