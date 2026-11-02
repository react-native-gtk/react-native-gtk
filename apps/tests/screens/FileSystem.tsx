import {Directory, Paths} from '@react-native-gtk/file-system';
import {StyleSheet, Text, View} from 'react-native';

// What the file system package answers, one line each from (24, 24): the
// app's directories, in a home of the tests' own, then a directory in the
// cache made with the directories it is in, made again, and one whose
// parent is missing.
export default function FileSystem() {
  const nested = new Directory(Paths.cache, 'made here', '.', 'nested');
  nested.create({intermediates: true, idempotent: true});
  const missing = new Directory(Paths.cache, 'missing', 'child');
  return (
    <View style={styles.screen}>
      <Text style={styles.text}>Document: {tail(Paths.document.uri, 3)}</Text>
      <Text style={styles.text}>Cache: {tail(Paths.cache.uri, 2)}</Text>
      <Text style={styles.text}>
        Exist: {String(Paths.document.exists)}, {String(Paths.cache.exists)}
      </Text>
      <Text style={styles.text}>
        Made: {nested.uri.slice(Paths.cache.uri.length)}, {nested.name}, {String(nested.exists)}
      </Text>
      <Text style={styles.text}>Made again: {attempt(() => nested.create())}</Text>
      <Text style={styles.text}>
        Made again, idempotent: {attempt(() => nested.create({idempotent: true}))}
      </Text>
      <Text style={styles.text}>Missing parent: {attempt(() => missing.create())}</Text>
      <Text style={styles.text}>Not a file URI: {attempt(() => new Directory('/tmp'))}</Text>
    </View>
  );
}

// A directory's URI from its home, which is the tests' own: its last
// segments.
function tail(uri: string, segments: number): string {
  return uri
    .split('/')
    .slice(-segments - 1)
    .join('/');
}

// What an attempt does: nothing, or the error it throws, without the
// directory's path in the tests' home.
function attempt(action: () => unknown): string {
  try {
    action();
    return 'done';
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return message.replace(/ \/.*: /, ': ');
  }
}

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 12},
  text: {fontSize: 15, color: '#3d3846'},
});
