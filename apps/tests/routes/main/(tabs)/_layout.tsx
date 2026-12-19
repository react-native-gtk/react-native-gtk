import {Tabs} from '@react-native-gtk/router';

export default function TabsLayout() {
  return (
    <Tabs>
      <Tabs.Screen name="index" options={{title: 'Home'}} />
      <Tabs.Screen name="settings" options={{title: 'Settings'}} />
      <Tabs.Screen name="about" options={{title: 'About', tabBarHidden: true}} />
    </Tabs>
  );
}
