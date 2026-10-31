import {FlatList, ScrollView, StyleSheet, Text, View} from 'react-native';

const ROWS = Array.from({length: 40}, (_, index) => `Row ${index + 1}`);

function Rows() {
  return ROWS.map(row => (
    <Text key={row} style={styles.row}>
      {row}
    </Text>
  ));
}

// Lists 180 by 240 in a row from (24, 24), of rows 40 high. Each opens at a
// later row: the first by contentOffset, at row 11, the second too, without
// scrolling (scrollEnabled), and the third, a FlatList, by initialScrollIndex,
// at row 21.
export default function ScrollViewOptions() {
  return (
    <View style={styles.screen}>
      <ScrollView style={styles.list} contentOffset={{x: 0, y: 400}}>
        <Rows />
      </ScrollView>
      <ScrollView
        style={styles.list}
        contentOffset={{x: 0, y: 400}}
        scrollEnabled={false}>
        <Rows />
      </ScrollView>
      <FlatList
        style={styles.list}
        data={ROWS}
        initialScrollIndex={20}
        getItemLayout={(_, index) => ({
          length: 40,
          offset: 40 * index,
          index,
        })}
        renderItem={({item}) => <Text style={styles.row}>{item}</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: 24,
    gap: 24,
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#ffffff',
  },
  list: {flexGrow: 0, width: 180, height: 240, backgroundColor: '#deddda'},
  row: {height: 40, fontSize: 16},
});
