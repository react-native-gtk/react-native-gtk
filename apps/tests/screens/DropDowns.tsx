import {Button, DropDown} from '@react-native-gtk/gtk/components';
import {useState} from 'react';
import {PlatformColor, StyleSheet, Text, View} from 'react-native';

const SORTS = [
  {value: 'name', label: 'Name'},
  {value: 'date', label: 'Date Added'},
  {value: 'size', label: 'Size'},
];

// The sorts once changed: one renamed, one removed, one added.
const CHANGED_SORTS = [
  {value: 'name', label: 'Title'},
  {value: 'size', label: 'Size'},
  {value: 'rating', label: 'Rating'},
];

const VIEWS = [
  {value: 'grid', label: 'Grid'},
  {value: 'list', label: 'List'},
];

// Real GtkDropDowns, in a column from (24, 24), 12 apart, each as wide as
// its chosen item: "Sort By", named by its label, follows what a person
// chooses; "View", described by its tooltip, stays on Grid, as its value
// does; "Quality" is disabled. Below them, what the app heard, and a button
// that changes Sort By's items: Name renamed Title, Date Added removed, and
// Rating added. With libadwaita, Sort By is at (24, 24) to (108, 58) while
// it shows Name, View at (24, 70) to (97, 104), Quality at (24, 116) to
// (100, 150), what the app heard at y 171, and Change Sorts at (24, 191) to
// (156, 225).
export default function DropDowns() {
  const [sort, setSort] = useState('name');
  const [changed, setChanged] = useState(false);
  const [chosen, setChosen] = useState(0);
  const [ignored, setIgnored] = useState(0);
  return (
    <View style={styles.screen}>
      <DropDown
        accessibilityLabel="Sort By"
        items={changed ? CHANGED_SORTS : SORTS}
        value={sort}
        onValueChange={value => {
          setSort(value);
          setChosen(chosen + 1);
        }}
      />
      <DropDown
        accessibilityLabel="View"
        tooltip="How the albums show"
        items={VIEWS}
        value="grid"
        onValueChange={() => setIgnored(ignored + 1)}
      />
      <DropDown
        accessibilityLabel="Quality"
        items={[{value: 'high', label: 'High'}]}
        value="high"
        disabled
      />
      <Text style={styles.text}>
        Sort: {sort}, chosen: {chosen}, ignored: {ignored}
      </Text>
      <Button title="Change Sorts" onPress={() => setChanged(true)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: 24,
    gap: 12,
    alignItems: 'flex-start',
    backgroundColor: PlatformColor('window-bg-color'),
  },
  text: {color: PlatformColor('window-fg-color')},
});
