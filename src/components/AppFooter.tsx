import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { typography } from '../theme/typography';
import { HomeIcon, OrdersIcon, SettingsIcon } from './Icons';

export type ConsumerTabName = 'home' | 'orders' | 'settings';

type Props = {
  activeTab: ConsumerTabName;
  onSelectTab: (tab: ConsumerTabName) => void;
  ordersBadgeCount?: number;
  navigationDisabled?: boolean;
};

/**
 * Common bottom navigation tab bar shared across all post-login consumer pages
 * (Home, Orders, Settings).
 */
export function AppFooter({
  activeTab,
  onSelectTab,
  ordersBadgeCount = 0,
  navigationDisabled = false,
}: Props) {
  let insets = { top: 0, bottom: 0, left: 0, right: 0 };
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    insets = useSafeAreaInsets();
  } catch {
    // Fallback if rendered outside SafeAreaProvider in tests.
  }

  const tabs: Array<{
    key: ConsumerTabName;
    label: string;
    badge?: number;
  }> = [
    { key: 'home', label: 'Home' },
    { key: 'orders', label: 'Orders', badge: ordersBadgeCount },
    { key: 'settings', label: 'Settings' },
  ];

  return (
    <View
      testID="common-app-footer"
      style={[styles.container, { paddingBottom: Math.max(insets.bottom, 6) }]}>
      <View style={styles.bar}>
        {tabs.map(tab => {
          const isActive = activeTab === tab.key;
          const iconColor = isActive ? colors.primary : colors.onSurfaceVariant;

          return (
            <TouchableOpacity
              key={tab.key}
              testID={`footer-tab-${tab.key}`}
              style={[
                styles.tabItem,
                navigationDisabled && !isActive && styles.tabDisabled,
              ]}
              onPress={() => onSelectTab(tab.key)}
              disabled={navigationDisabled}
              activeOpacity={0.75}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive, disabled: navigationDisabled }}
              accessibilityLabel={tab.label}>
              <View style={styles.iconContainer}>
                {tab.key === 'home' && (
                  <HomeIcon color={iconColor} size={22} filled={isActive} />
                )}
                {tab.key === 'orders' && (
                  <OrdersIcon color={iconColor} size={22} filled={isActive} />
                )}
                {tab.key === 'settings' && (
                  <SettingsIcon color={iconColor} size={22} filled={isActive} />
                )}
                {tab.badge && tab.badge > 0 ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{tab.badge}</Text>
                  </View>
                ) : null}
              </View>
              <Text
                style={[
                  styles.label,
                  isActive ? styles.labelActive : styles.labelInactive,
                ]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: 'rgba(250, 248, 255, 0.96)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(226, 231, 255, 0.85)',
    zIndex: 50,
  },
  bar: {
    height: 64,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  tabItem: {
    minWidth: 56,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  tabDisabled: {
    opacity: 0.45,
  },
  iconContainer: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: typography.fontFamily,
    fontSize: 11,
  },
  labelActive: {
    fontWeight: typography.weightSemibold,
    color: colors.primary,
  },
  labelInactive: {
    fontWeight: '500',
    color: colors.onSurfaceVariant,
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.secondary,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 9,
    color: colors.onSurface,
  },
});
