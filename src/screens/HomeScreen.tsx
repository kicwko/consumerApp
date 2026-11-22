import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { KweeckoLogo } from '../components/KweeckoLogo';
import { signOutUser, type User } from '../services/firebaseAuth';
import { colors } from '../theme/colors';
import { typography } from '../theme/typography';

type Props = {
  user: User;
  /**
   * Name just entered on the profile-completion form, if any. Firebase's
   * auth-state listener doesn't re-fire after updateProfile(), so the
   * `user` object held by the caller can be stale right after the form is
   * submitted — this lets the caller hand over the fresh name directly
   * instead of waiting on that stale object.
   */
  nameOverride?: string | null;
};

/**
 * Simple post-login landing screen for the consumer app. Just confirms the
 * signed-in identity with a welcome message — booking/catalog screens come
 * later.
 */
export function HomeScreen({ user, nameOverride }: Props) {
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOutUser();
    } finally {
      setSigningOut(false);
    }
  };

  const displayName = nameOverride?.trim() || getDisplayName(user);

  return (
    <View style={styles.screen}>
      <KweeckoLogo />

      <View style={styles.card}>
        <Text style={styles.greeting}>Welcome, {displayName} 👋</Text>
        <Text style={styles.subtext}>Great to have you on Kweecko.</Text>
      </View>

      <TouchableOpacity
        style={styles.signOutButton}
        onPress={handleSignOut}
        disabled={signingOut}
        activeOpacity={0.85}>
        {signingOut ? (
          <ActivityIndicator color={colors.coral} />
        ) : (
          <Text style={styles.signOutButtonText}>Sign Out</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

/** Picks the best available name to greet the user with. */
function getDisplayName(user: User): string {
  if (user.displayName && user.displayName.trim()) {
    return user.displayName.trim();
  }
  if (user.phoneNumber) {
    return user.phoneNumber;
  }
  if (user.email) {
    return user.email;
  }
  return 'there';
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.backgroundPeach,
    paddingHorizontal: 24,
    paddingTop: 32,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    marginTop: 32,
  },
  greeting: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 22,
    color: colors.textDark,
  },
  subtext: {
    fontFamily: typography.fontFamily,
    fontSize: 15,
    color: colors.textMuted,
    marginTop: 6,
  },
  signOutButton: {
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.coral,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 32,
  },
  signOutButtonText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 16,
    color: colors.coral,
  },
});
