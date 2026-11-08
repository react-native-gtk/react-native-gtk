import {HeaderBar, NavigationPage, NavigationView, ToolbarView} from '@react-native-gtk/adwaita';
import {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

// A navigation view whose pages each have a header bar, 46 high, which
// shows the page's title and, from the second page, the back button, a 34 by
// 34 button at (6, 6). Below it, the first page has a 160 by 40 button at
// (24, 70), which pushes the next page. The others have one there which pops
// the page from JavaScript, and the one that pushes the next page below it,
// at (24, 134). A blue border marks the button with the keyboard focus, which
// is logged, as "Navigation: push 1 focused". Each
// page shows the last page the user popped, which onPopped reports.
// Run with the Adwaita package.
export default function NavigationScreen() {
  const [pages, setPages] = useState([1]);
  const [popped, setPopped] = useState('none');
  const [focused, setFocused] = useState<string | null>(null);
  const focusable = (name: string) => ({
    onFocus: () => {
      console.log(`Navigation: ${name} focused`);
      setFocused(name);
    },
    onBlur: () => setFocused(current => (current === name ? null : current)),
    style: [styles.button, focused === name && styles.focused],
  });
  return (
    <NavigationView>
      {pages.map(page => (
        <NavigationPage
          key={page}
          title={`Page ${page}`}
          onPopped={() => {
            setPages(current => current.filter(other => other !== page));
            setPopped(`Page ${page}`);
          }}>
          <ToolbarView topBar={<HeaderBar />}>
            <View style={styles.content}>
              {page > 1 && (
                <Pressable
                  onPress={() => setPages(current => current.slice(0, -1))}
                  {...focusable(`pop ${page}`)}>
                  <Text style={styles.text}>Pop page {page}</Text>
                </Pressable>
              )}
              <Pressable
                onPress={() => setPages(current => [...current, page + 1])}
                {...focusable(`push ${page}`)}>
                <Text style={styles.text}>Push page {page + 1}</Text>
              </Pressable>
              <Text style={styles.text}>Popped by the user: {popped}</Text>
            </View>
          </ToolbarView>
        </NavigationPage>
      ))}
    </NavigationView>
  );
}

const styles = StyleSheet.create({
  content: {flex: 1, padding: 24, gap: 24, alignItems: 'flex-start'},
  button: {
    width: 160,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 6,
    backgroundColor: '#deddda',
  },
  focused: {borderWidth: 2, borderColor: '#3584e4'},
  text: {fontSize: 15, color: '#3d3846'},
});
