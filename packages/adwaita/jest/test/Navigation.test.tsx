import {
  createAdwaitaSidebarNavigator,
  createAdwaitaStackNavigator,
  createAdwaitaTabNavigator,
} from '@react-native-gtk/adwaita-navigation';
import {Button} from '@react-native-gtk/gtk/components';
import {NavigationContainer, useNavigation} from '@react-navigation/native';
import {render, screen, userEvent} from '@testing-library/react-native';
import {Text} from 'react-native';

function Home() {
  const navigation = useNavigation<any>();
  return <Button title="Open Details" onPress={() => navigation.navigate('Details')} />;
}

function Details() {
  return <Text>The details</Text>;
}

test("a stack shows its top page, which its header bar's back button pops", async () => {
  const Stack = createAdwaitaStackNavigator();
  await render(
    <NavigationContainer>
      <Stack.Navigator>
        <Stack.Screen name="Home" component={Home} />
        <Stack.Screen name="Details" component={Details} />
      </Stack.Navigator>
    </NavigationContainer>,
  );
  expect(screen.getByText('Home')).toBeOnTheScreen();
  expect(screen.queryByRole('button', {name: 'Back'})).not.toBeOnTheScreen();

  await userEvent.press(screen.getByRole('button', {name: 'Open Details'}));
  expect(screen.getByText('The details')).toBeOnTheScreen();
  expect(screen.queryByRole('button', {name: 'Open Details'})).not.toBeOnTheScreen();

  await userEvent.press(screen.getByRole('button', {name: 'Back'}));
  expect(screen.getByRole('button', {name: 'Open Details'})).toBeOnTheScreen();
  expect(screen.queryByText('The details')).not.toBeOnTheScreen();
});

test("tabs switch the page a switcher's tab names", async () => {
  const Tabs = createAdwaitaTabNavigator();
  await render(
    <NavigationContainer>
      <Tabs.Navigator>
        <Tabs.Screen name="Home" component={Home} />
        <Tabs.Screen name="Details" component={Details} options={{tabBarBadge: 3}} />
      </Tabs.Navigator>
    </NavigationContainer>,
  );
  expect(screen.getByRole('tab', {name: 'Home'})).toBeSelected();
  expect(screen.getByRole('tabpanel', {name: 'Home'})).toBeOnTheScreen();
  expect(screen.getByText('3')).toBeOnTheScreen();

  await userEvent.press(screen.getByRole('tab', {name: 'Details'}));
  expect(screen.getByRole('tab', {name: 'Details'})).toBeSelected();
  expect(screen.getByText('The details')).toBeOnTheScreen();
  expect(screen.queryByRole('tabpanel', {name: 'Home'})).not.toBeOnTheScreen();
});

test("a sidebar's rows switch its content", async () => {
  const Sidebar = createAdwaitaSidebarNavigator();
  await render(
    <NavigationContainer>
      <Sidebar.Navigator sidebarTitle="Mail">
        <Sidebar.Screen name="Inbox" component={Home} />
        <Sidebar.Screen name="Sent" component={Details} />
      </Sidebar.Navigator>
    </NavigationContainer>,
  );
  expect(screen.getByRole('listitem', {name: 'Inbox'})).toBeSelected();

  await userEvent.press(screen.getByRole('listitem', {name: 'Sent'}));
  expect(screen.getByRole('listitem', {name: 'Sent'})).toBeSelected();
  expect(screen.getByText('The details')).toBeOnTheScreen();
});
