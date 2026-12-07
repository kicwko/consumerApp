import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { BellIcon } from './Icons';
import { KweeckoLogo } from './KweeckoLogo';

type Props = {
  onPressLogo?: () => void;
  onPressNotifications?: () => void;
  unreadNotificationsCount?: number;
  navigationDisabled?: boolean;
};

/**
 * Common fixed-style top header rendered across all post-login consumer pages.
 * Displays the Kweecko brand wordmark on the left and notification control
 * on the right.
 */
export function AppHeader({
  onPressLogo,
  onPressNotifications,
  unreadNotificationsCount = 0,
  navigationDisabled = false,
}: Props) {
  let insets = { top: 0, bottom: 0, left: 0, right: 0 };
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    insets = useSafeAreaInsets();
  } catch {
    // Fallback if rendered outside SafeAreaProvider in tests.
  }

  return (
    <View
      testID="common-app-header"
      style={[styles.container, { paddingTop: Math.max(insets.top, 8) }]}>
      <View style={styles.content}>
        <KweeckoLogo
          size="sm"
          showSubtitle={false}
          onPress={navigationDisabled ? undefined : onPressLogo}
          style={styles.logo}
        />

        <View style={styles.actions}>
          <TouchableOpacity
            testID="header-notifications-btn"
            style={[styles.bellButton, navigationDisabled && styles.disabledControl]}
            onPress={onPressNotifications}
            disabled={navigationDisabled}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Notifications">
            <BellIcon color={colors.onSurfaceVariant} size={20} />
            {unreadNotificationsCount > 0 ? (
              <View style={styles.bellDot} />
            ) : null}
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: 'rgba(250, 248, 255, 0.96)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(226, 231, 255, 0.85)',
    zIndex: 50,
  },
  content: {
    height: 60,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  logo: {
    flexShrink: 1,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bellButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceContainer,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  bellDot: {
    position: 'absolute',
    top: 7,
    right: 8,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: colors.secondary,
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
  },
  disabledControl: {
    opacity: 0.5,
  },
});
