import { CalendarCheck, CircleHelp, House, User, type LucideIcon } from 'lucide-react-native';
import { Tabs } from 'expo-router';
import { View } from 'react-native';
import { useTranslations } from 'use-intl';
import { colors, fontFamily, onDark } from '@/theme';

/** Active tab: ink icon on a lime pill, as the landing page marks its accents. */
function TabIcon({ Icon, focused }: { Icon: LucideIcon; focused: boolean }) {
  return (
    <View
      style={{
        width: 52,
        height: 30,
        borderRadius: 999,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: focused ? colors.lime : 'transparent',
      }}
    >
      <Icon
        color={focused ? colors.onLime : onDark.muted}
        size={20}
        strokeWidth={focused ? 2.2 : 1.8}
      />
    </View>
  );
}

export default function TabsLayout() {
  const t = useTranslations('student.tabs');
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.onPrimary,
        tabBarInactiveTintColor: onDark.faint,
        tabBarStyle: {
          backgroundColor: colors.night,
          borderTopColor: colors.night,
          paddingTop: 6,
          height: 84,
        },
        tabBarLabelStyle: {
          fontFamily: fontFamily.monoMedium,
          fontSize: 10,
          letterSpacing: 0.8,
          textTransform: 'uppercase',
          marginTop: 4,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('home'),
          tabBarIcon: ({ focused }) => <TabIcon Icon={House} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="quiz"
        options={{
          title: t('quiz'),
          tabBarIcon: ({ focused }) => <TabIcon Icon={CircleHelp} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="attendance"
        options={{
          title: t('attendance'),
          tabBarIcon: ({ focused }) => <TabIcon Icon={CalendarCheck} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t('profile'),
          tabBarIcon: ({ focused }) => <TabIcon Icon={User} focused={focused} />,
        }}
      />
    </Tabs>
  );
}
