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
import { useT } from '../i18n';
import { useTheme } from '../theme';

const Tab = createBottomTabNavigator();

// Text label for the bottom bar. Small, single-line, auto-shrinking so long
// translations (e.g. German) stay on one line and don't break the layout.
const label = (text: string) => ({ color }: { color: string }) => (
  <Text
    numberOfLines={1}
    adjustsFontSizeToFit
    style={{ color, fontSize: 12, fontWeight: '700', letterSpacing: 0.2 }}
  >
    {text}
  </Text>
);

export default function AppNavigator() {
  const { t } = useT();
  const c = useTheme();
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.textFaint,
        tabBarStyle: {
          backgroundColor: c.card,
          borderTopColor: c.border,
          borderTopWidth: 1,
          height: 60,
          paddingTop: 8,
          paddingBottom: 6,
        },
      }}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ tabBarIcon: label(t('nav.home')) }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ tabBarIcon: label(t('nav.profile')) }} />
    </Tab.Navigator>
  );
}
