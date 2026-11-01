import {PlatformColor, Text, View} from 'react-native';

export default function Starred() {
  return (
    <View style={{flex: 1, alignItems: 'center', justifyContent: 'center'}}>
      <Text style={{color: PlatformColor('window-fg-color')}}>
        No starred notes
      </Text>
    </View>
  );
}
