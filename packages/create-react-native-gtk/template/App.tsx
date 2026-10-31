import {
  type AdwaitaStackScreenProps,
  createAdwaitaStackNavigator,
} from '@react-native-gtk/adwaita-navigation';
import {NavigationContainer} from '@react-navigation/native';
import {Button, StyleSheet, Text, useColorScheme, View} from 'react-native';

type ParamList = {
  Home: undefined;
  Details: undefined;
};

const Stack = createAdwaitaStackNavigator<ParamList>();

export default function App() {
  return (
    <NavigationContainer>
      <Stack.Navigator>
        <Stack.Screen
          name="Home"
          component={HomeScreen}
          options={{title: 'HelloWorld'}}
        />
        <Stack.Screen
          name="Details"
          component={DetailsScreen}
          options={{title: 'Details'}}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

function HomeScreen({navigation}: AdwaitaStackScreenProps<ParamList, 'Home'>) {
  const color = useTextColor();
  return (
    <View style={styles.screen}>
      <Text style={[styles.title, {color}]}>Welcome to HelloWorld</Text>
      <Text style={[styles.body, {color}]}>Edit App.tsx to get started.</Text>
      <Button
        title="Open details"
        onPress={() => navigation.navigate('Details')}
      />
    </View>
  );
}

function DetailsScreen() {
  const color = useTextColor();
  return (
    <View style={styles.screen}>
      <Text style={[styles.body, {color}]}>
        This page is a native libadwaita page. Go back with the header bar's
        button.
      </Text>
    </View>
  );
}

function useTextColor() {
  return useColorScheme() === 'dark' ? '#ffffff' : '#000000';
}

const styles = StyleSheet.create({
  screen: {flex: 1, padding: 24, gap: 16},
  title: {fontSize: 24, fontWeight: 'bold'},
  body: {fontSize: 15},
});
