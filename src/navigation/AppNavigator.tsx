import { Ionicons } from '@expo/vector-icons';
import {
  BottomTabBar,
  BottomTabBarProps,
  createBottomTabNavigator,
} from '@react-navigation/bottom-tabs';
import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';
import { ActivityIndicator, Platform, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../auth/AuthContext';
import { AdminScreen } from '../screens/AdminScreen';
import { BillingScreen } from '../screens/BillingScreen';
import { ChannelsScreen } from '../screens/ChannelsScreen';
import { DashboardScreen } from '../screens/DashboardScreen';
import { InboxScreen } from '../screens/InboxScreen';
import { IdeaLabScreen } from '../screens/IdeaLabScreen';
import { LoginScreen } from '../screens/LoginScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { SchedulerScreen } from '../screens/SchedulerScreen';
import { useTheme } from '../theme/tokens';

const Tab = createBottomTabNavigator();
const AccountStack = createNativeStackNavigator();

function AccountStackNavigator() {
  const { palette } = useTheme();
  return (
    <AccountStack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: palette.surface },
        headerTintColor: palette.ink,
        headerTitleStyle: { fontWeight: '700' },
        contentStyle: { backgroundColor: palette.canvas },
      }}
    >
      <AccountStack.Screen
        name="ProfileHome"
        component={ProfileScreen}
        options={{ headerShown: false }}
      />
      <AccountStack.Screen
        name="Channels"
        component={ChannelsScreen}
        options={{ headerShown: false }}
      />
      <AccountStack.Screen
        name="Billing"
        component={BillingScreen}
        options={{ headerShown: false }}
      />
      <AccountStack.Screen
        name="Admin"
        component={AdminScreen}
        options={{ headerShown: false }}
      />
    </AccountStack.Navigator>
  );
}

function SafeBottomTabBar(props: BottomTabBarProps) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(
    insets.bottom,
    Platform.OS === 'android' ? 14 : 10,
  );

  return (
    <View
      style={{
        backgroundColor: palette.surface,
        borderTopWidth: 1,
        borderTopColor: palette.border,
        paddingBottom: bottomInset,
      }}
    >
      <BottomTabBar {...props} />
    </View>
  );
}

function MainTabNavigator() {
  const { palette } = useTheme();

  return (
    <Tab.Navigator
      safeAreaInsets={{ bottom: 0 }}
      tabBar={(props) => <SafeBottomTabBar {...props} />}
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor: palette.surface,
          borderTopWidth: 0,
          elevation: 0,
          height: 66,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarActiveTintColor: palette.accentInk,
        tabBarInactiveTintColor: palette.inkMuted,
        tabBarLabelStyle: { fontSize: 11.5, fontWeight: '600', marginTop: 2 },
        tabBarIcon: ({ color, size, focused }) => {
          const iconMap: Record<
            string,
            [keyof typeof Ionicons.glyphMap, keyof typeof Ionicons.glyphMap]
          > = {
            Dashboard: ['grid', 'grid-outline'],
            Ideas: ['bulb', 'bulb-outline'],
            Posts: ['calendar', 'calendar-outline'],
            Inbox: ['chatbubble-ellipses', 'chatbubble-ellipses-outline'],
            Account: ['person-circle', 'person-circle-outline'],
          };
          const [activeIcon, inactiveIcon] = iconMap[route.name] || [
            'ellipse',
            'ellipse-outline',
          ];
          return (
            <View
              style={{
                backgroundColor: focused ? palette.navActive : 'transparent',
                borderRadius: 16,
                paddingHorizontal: 14,
                paddingVertical: 4,
              }}
            >
              <Ionicons
                name={focused ? activeIcon : inactiveIcon}
                size={Math.min(22, size)}
                color={color}
              />
            </View>
          );
        },
      })}
    >
      <Tab.Screen name="Dashboard" component={DashboardScreen} options={{ title: 'Home' }} />
      <Tab.Screen name="Ideas" component={IdeaLabScreen} options={{ title: 'Ideas' }} />
      <Tab.Screen name="Posts" component={SchedulerScreen} options={{ title: 'Posts' }} />
      <Tab.Screen name="Inbox" component={InboxScreen} options={{ title: 'Inbox' }} />
      <Tab.Screen
        name="Account"
        component={AccountStackNavigator}
        options={{ title: 'Account' }}
      />
    </Tab.Navigator>
  );
}

export function AppNavigator() {
  const { palette } = useTheme();
  const { booting, isAuthenticated } = useAuth();

  const navTheme =
    palette.mode === 'dark'
      ? {
          ...DarkTheme,
          colors: {
            ...DarkTheme.colors,
            background: palette.canvas,
            card: palette.surface,
            text: palette.ink,
            border: palette.border,
            primary: palette.accent,
          },
        }
      : {
          ...DefaultTheme,
          colors: {
            ...DefaultTheme.colors,
            background: palette.canvas,
            card: palette.surface,
            text: palette.ink,
            border: palette.border,
            primary: palette.accent,
          },
        };

  if (booting) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: palette.canvas,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
        }}
      >
        <ActivityIndicator size="large" color={palette.accent} />
        <Text style={{ color: palette.inkSecondary, fontSize: 13.5, fontWeight: '600' }}>
          Connecting to AIFeedHQ...
        </Text>
      </View>
    );
  }

  return (
    <NavigationContainer theme={navTheme}>
      {isAuthenticated ? <MainTabNavigator /> : <LoginScreen />}
    </NavigationContainer>
  );
}
