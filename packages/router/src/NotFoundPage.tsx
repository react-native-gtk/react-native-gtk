import {StatusPage} from '@react-native-gtk/adwaita';
import {useNavigation} from '@react-navigation/native';
import {useLayoutEffect} from 'react';

import {usePathname} from './hooks';

const TITLE = 'Page not found';

// What shows for what matches no route, without a +not-found file: a status
// page, as GNOME's apps show an empty state, with the path that matched
// nothing.
export function NotFoundPage() {
  const navigation = useNavigation();
  useLayoutEffect(() => {
    navigation.setOptions({title: TITLE});
  }, [navigation]);
  return <StatusPage title={TITLE} description={usePathname()} />;
}
