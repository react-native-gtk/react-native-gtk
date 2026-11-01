import {SearchEntry} from '@react-native-gtk/gtk/entry';
import {useState} from 'react';
import {FlatList, PlatformColor, Text, View} from 'react-native';
import {notes} from '../notes';

export default function AllNotes() {
  const [search, setSearch] = useState('');
  const found = notes.filter(note =>
    note.title.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <View style={{flex: 1, padding: 24, gap: 16}}>
      <SearchEntry
        value={search}
        onChangeText={setSearch}
        placeholder="Search notes"
      />
      <FlatList
        data={found}
        contentContainerStyle={{gap: 8}}
        renderItem={({item}) => (
          <View style={card}>
            <Text style={{color, fontWeight: 'bold'}}>{item.title}</Text>
            <Text style={{color, opacity: 0.7}}>{item.body}</Text>
          </View>
        )}
      />
    </View>
  );
}

const color = PlatformColor('card-fg-color');
const card = {
  padding: 14,
  gap: 4,
  borderRadius: 12,
  backgroundColor: PlatformColor('card-bg-color'),
};
