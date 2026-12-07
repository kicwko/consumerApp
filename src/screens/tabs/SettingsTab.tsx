import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type { CustomerRecord } from '../../services/consumerApi';
import { signOutUser, type User } from '../../services/firebaseAuth';
import { colors, elevation } from '../../theme/colors';
import { typography } from '../../theme/typography';

type Props = {
  user: User;
  customer: CustomerRecord | null;
  displayName: string;
  onRefreshCustomer: () => Promise<void>;
};

/**
 * Settings / Account tab sharing the common AppHeader and AppFooter.
 * Displays real resident data fetched from DB and provides Sign Out.
 */
export function SettingsTab({
  user,
  customer,
  displayName,
  onRefreshCustomer,
}: Props) {
  const [signingOut, setSigningOut] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOutUser();
    } finally {
      setSigningOut(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshCustomer();
    } finally {
      setRefreshing(false);
    }
  };

  const photoUri = customer?.photo || customer?.avatar || user.photoURL || null;
  const statusLabel = customer?.customerStatus || customer?.status || 'Active';

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      <Text style={styles.heading}>Account &amp; Settings</Text>

      {/* Resident Profile Card */}
      <View style={styles.profileCard}>
        <View style={styles.avatarCircle}>
          {photoUri ? (
            <Image source={{ uri: photoUri }} style={styles.avatarImage} />
          ) : (
            <Text style={styles.avatarInitial}>
              {displayName.charAt(0).toUpperCase()}
            </Text>
          )}
        </View>
        <View style={styles.profileInfo}>
          <Text style={styles.profileName}>{displayName}</Text>
          {customer?.consumerID ? (
            <Text style={styles.consumerId}>{customer.consumerID}</Text>
          ) : null}
          <View style={styles.statusPill}>
            <Text style={styles.statusText}>{statusLabel}</Text>
          </View>
        </View>
      </View>

      {/* Real DB Details */}
      <View style={styles.detailsCard}>
        <DetailRow
          label="Email"
          value={customer?.email || user.email || 'Not provided'}
        />
        <DetailRow
          label="Mobile Number"
          value={customer?.mobileNumber || user.phoneNumber || 'Not provided'}
        />
        <DetailRow
          label="Gender"
          value={customer?.gender || 'Not provided'}
        />
        <DetailRow
          label="Date of Birth"
          value={customer?.dateOfBirth || 'Not provided'}
        />
        <DetailRow
          label="Society Address"
          value={customer?.location?.address || 'Not set'}
          isLast
        />
      </View>

      <TouchableOpacity
        style={styles.refreshBtn}
        onPress={handleRefresh}
        disabled={refreshing}
        activeOpacity={0.85}>
        {refreshing ? (
          <ActivityIndicator color={colors.primary} size="small" />
        ) : (
          <Text style={styles.refreshBtnText}>Refresh Profile from DB</Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity
        testID="settings-sign-out-btn"
        style={styles.signOutButton}
        onPress={handleSignOut}
        disabled={signingOut}
        activeOpacity={0.85}>
        {signingOut ? (
          <ActivityIndicator color={colors.error} />
        ) : (
          <Text style={styles.signOutButtonText}>Sign Out</Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

function DetailRow({
  label,
  value,
  isLast = false,
}: {
  label: string;
  value: string;
  isLast?: boolean;
}) {
  return (
    <View style={[styles.detailRow, !isLast && styles.detailRowBorder]}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  content: {
    padding: 16,
    gap: 14,
  },
  heading: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 22,
    color: colors.onSurface,
  },
  profileCard: {
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.surfaceContainerHigh,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    ...elevation.shadowSm,
  },
  avatarCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: 60,
    height: 60,
  },
  avatarInitial: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 22,
    color: colors.white,
  },
  profileInfo: {
    flex: 1,
    gap: 4,
  },
  profileName: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 17,
    color: colors.onSurface,
  },
  consumerId: {
    fontFamily: typography.fontFamily,
    fontSize: 12,
    color: colors.onSurfaceVariant,
  },
  statusPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: colors.badgeActiveBg,
    borderWidth: 1,
    borderColor: colors.badgeActiveBorder,
  },
  statusText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 10.5,
    color: colors.badgeActiveText,
  },
  detailsCard: {
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.surfaceContainerHigh,
    paddingHorizontal: 16,
    ...elevation.shadowSm,
  },
  detailRow: {
    paddingVertical: 12,
    gap: 3,
  },
  detailRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceContainerLow,
  },
  detailLabel: {
    fontFamily: typography.fontFamily,
    fontSize: 11.5,
    fontWeight: typography.weightSemibold,
    color: colors.onSurfaceVariant,
  },
  detailValue: {
    fontFamily: typography.fontFamily,
    fontSize: 14,
    color: colors.onSurface,
    fontWeight: '500',
  },
  refreshBtn: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.primaryFixedDim,
    backgroundColor: colors.surfaceContainerLow,
    paddingVertical: 13,
    alignItems: 'center',
  },
  refreshBtnText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 14,
    color: colors.primary,
  },
  signOutButton: {
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.error,
    backgroundColor: colors.surfaceContainerLowest,
    paddingVertical: 14,
    alignItems: 'center',
  },
  signOutButtonText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 15,
    color: colors.error,
  },
});
