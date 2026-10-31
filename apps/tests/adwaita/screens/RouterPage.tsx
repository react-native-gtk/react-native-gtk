import {
  type Href,
  Link,
  useGlobalSearchParams,
  useLocalSearchParams,
  usePathname,
  useRouter,
  useSegments,
} from '@react-native-gtk/router';
import type {ReactNode} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

// What the router's test pages show: 160 by 40 buttons in rows of four, at x 24,
// 208, 392 and 576, the first row 24 below whatever is above, the next 64 lower;
// below them, where the router says the app is.
export function RouterPage({children}: {children?: ReactNode}) {
  const router = useRouter();
  return (
    <View style={styles.page}>
      <View style={styles.buttons}>{children}</View>
      <Text style={styles.text}>Pathname: {usePathname()}</Text>
      <Text style={styles.text}>Segments: {useSegments().join(' ')}</Text>
      <Text style={styles.text}>
        Local: {JSON.stringify(useLocalSearchParams())}
      </Text>
      <Text style={styles.text}>
        Global: {JSON.stringify(useGlobalSearchParams())}
      </Text>
      <Text style={styles.text}>
        Can go back: {router.canGoBack() ? 'yes' : 'no'}
      </Text>
    </View>
  );
}

export function RouterButton({
  label,
  onPress,
}: {
  label: string;
  onPress?: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={styles.button}>
      <Text style={styles.text}>{label}</Text>
    </Pressable>
  );
}

export function RouterLink({
  label,
  href,
  push,
  replace,
}: {
  label: string;
  href: Href;
  push?: boolean;
  replace?: boolean;
}) {
  return (
    <Link href={href} push={push} replace={replace} asChild>
      <RouterButton label={label} />
    </Link>
  );
}

const styles = StyleSheet.create({
  page: {flex: 1, padding: 24, gap: 8},
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 24,
    marginBottom: 16,
  },
  button: {
    width: 160,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 6,
    backgroundColor: '#deddda',
  },
  text: {fontSize: 15, color: '#3d3846'},
});
