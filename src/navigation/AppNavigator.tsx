/**
 * AppNavigator — the main shell: Home (fireplace control) + Profile (device &
 * settings), with a dark icon-only bottom bar to match the final design.
 *
 * The old per-feature tabs (Ambience/Audio/Climate/Settings) are folded into the
 * Home control screen and Profile.
 */
import { Text } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import HomeScreen from '../screens/HomeScreen';
import ProfileScreen from '../screens/ProfileScreen';

const Tab = createBottomTabNavigator();

const icon = (emoji: string) => ({ color }: { color: string }) => (
  <Text style={{ fontSize: 20, opacity: color === '#f97316' ? 1 : 0.5 }}>{emoji}</Text>
);

export default function AppNavigator() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        tabBarActiveTintColor: '#f97316',
        tabBarInactiveTintColor: '#6b6058',
        tabBarStyle: {
          backgroundColor: '#161210',
          borderTopColor: 'rgba(255,255,255,0.06)',
          borderTopWidth: 1,
          height: 62,
          paddingTop: 6,
        },
      }}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ tabBarIcon: icon('🏠') }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ tabBarIcon: icon('👤') }} />
    </Tab.Navigator>
  );
}
