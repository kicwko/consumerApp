/**
 * Kweecko Consumer App
 * Native app for customers to get work done.
 *
 * @format
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GradientButton } from './src/components/GradientButton';
import { KweeckoLogo } from './src/components/KweeckoLogo';
import { BlockedStatusScreen } from './src/screens/BlockedStatusScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { ProfileFormScreen } from './src/screens/ProfileFormScreen';
import { RegisterScreen } from './src/screens/RegisterScreen';
import { SignInScreen } from './src/screens/SignInScreen';
import { WelcomeScreen } from './src/screens/WelcomeScreen';
import {
  getCustomerData,
  isCustomerBlocked,
  isCustomerNew,
  type CustomerRecord,
} from './src/services/consumerApi';
import {
  signOutUser,
  subscribeToAuthState,
  type User,
} from './src/services/firebaseAuth';
import { configureGoogleSignIn } from './src/services/googleAuth';
import { clearHomeMemoryCache } from './src/services/homeCacheService';
import { colors } from './src/theme/colors';
import { typography } from './src/theme/typography';

type AuthScreen = 'welcome' | 'signin' | 'register';

type CustomerGateState =
  | { phase: 'idle' }
  | { phase: 'loading' }
  | {
    phase: 'blocked';
    status: string;
    comment: string;
    consumerID?: string;
  }
  | { phase: 'new'; customer: CustomerRecord | null }
  | { phase: 'active'; customer: CustomerRecord | null }
  | { phase: 'error'; message: string };

function App() {
  const [authScreen, setAuthScreen] = useState<AuthScreen>('welcome');
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [customerGate, setCustomerGate] = useState<CustomerGateState>({
    phase: 'idle',
  });
  const [profileName, setProfileName] = useState<string | null>(null);
  const [statusCheckNonce, setStatusCheckNonce] = useState(0);

  useEffect(() => {
    configureGoogleSignIn();
    const unsubscribe = subscribeToAuthState(nextUser => {
      setUser(nextUser);
      setCheckingAuth(false);
    });
    return unsubscribe;
  }, []);

  const retryStatusCheck = useCallback(() => {
    setStatusCheckNonce(prev => prev + 1);
  }, []);

  useEffect(() => {
    if (!user) {
      setCustomerGate({ phase: 'idle' });
      setProfileName(null);
      clearHomeMemoryCache();
      return;
    }

    let cancelled = false;
    setCustomerGate({ phase: 'loading' });

    getCustomerData(user)
      .then(result => {
        if (cancelled) {
          return;
        }
        if (isCustomerBlocked(result)) {
          setCustomerGate({
            phase: 'blocked',
            status: result.status,
            comment: result.comment,
            consumerID: result.consumerID,
          });
          return;
        }
        if (isCustomerNew(result)) {
          setCustomerGate({
            phase: 'new',
            customer: result.data,
          });
          return;
        }
        setCustomerGate({
          phase: 'active',
          customer: result.data,
        });
      })
      .catch(err => {
        if (cancelled) {
          return;
        }
        setCustomerGate({
          phase: 'error',
          message:
            (err as { message?: string } | null)?.message ??
            'Could not verify your account status. Please try again.',
        });
      });

    return () => {
      cancelled = true;
    };
  }, [user, statusCheckNonce]);

  let content;
  if (
    checkingAuth ||
    (user && (customerGate.phase === 'idle' || customerGate.phase === 'loading'))
  ) {
    content = (
      <View style={styles.loadingScreen}>
        <ActivityIndicator color={colors.primaryContainer} size="large" />
        {user ? (
          <Text style={styles.loadingText}>Checking your account...</Text>
        ) : null}
      </View>
    );
  } else if (user && customerGate.phase === 'blocked') {
    content = (
      <BlockedStatusScreen
        status={customerGate.status}
        comment={customerGate.comment}
        consumerID={customerGate.consumerID}
        identifier={user.phoneNumber || user.email || undefined}
        onRetry={retryStatusCheck}
      />
    );
  } else if (user && customerGate.phase === 'new') {
    content = (
      <ProfileFormScreen
        user={user}
        existingCustomer={customerGate.customer}
        onComplete={name => {
          setProfileName(name);
          setCustomerGate({
            phase: 'active',
            customer: customerGate.customer,
          });
        }}
      />
    );
  } else if (user && customerGate.phase === 'error') {
    content = (
      <View style={styles.errorScreen}>
        <KweeckoLogo compact />
        <View style={styles.errorCard}>
          <Text style={styles.errorHeading}>Unable to Verify Status</Text>
          <Text style={styles.errorMessage}>{customerGate.message}</Text>
          <GradientButton
            label="Try Again"
            borderRadius={12}
            onPress={retryStatusCheck}
            style={styles.retryCta}
          />
          <TouchableOpacity
            style={styles.signOutButton}
            onPress={() => signOutUser()}
            activeOpacity={0.85}>
            <Text style={styles.signOutButtonText}>Sign Out</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  } else if (user) {
    const resolvedName =
      profileName ||
      (customerGate.phase === 'active' ? customerGate.customer?.name : null) ||
      null;
    const activeCustomer =
      customerGate.phase === 'active' ? customerGate.customer : null;
    content = (
      <HomeScreen
        user={user}
        nameOverride={resolvedName}
        customer={activeCustomer}
      />
    );
  } else if (authScreen === 'signin') {
    content = (
      <SignInScreen
        onBack={() => setAuthScreen('welcome')}
        onGoToRegister={() => setAuthScreen('register')}
      />
    );
  } else if (authScreen === 'register') {
    content = (
      <RegisterScreen
        onBack={() => setAuthScreen('welcome')}
        onGoToSignIn={() => setAuthScreen('signin')}
      />
    );
  } else {
    content = (
      <WelcomeScreen
        onSignIn={() => setAuthScreen('signin')}
        onRegister={() => setAuthScreen('register')}
      />
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" />
      <View style={styles.container}>{content}</View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingScreen: {
    flex: 1,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    fontFamily: typography.fontFamily,
    fontSize: 14,
    color: colors.onSurfaceVariant,
  },
  errorScreen: {
    flex: 1,
    backgroundColor: colors.surface,
    paddingHorizontal: 24,
    justifyContent: 'center',
  },
  errorCard: {
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.surfaceContainerHigh,
    padding: 20,
    marginTop: 24,
  },
  errorHeading: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 20,
    color: colors.onSurface,
  },
  errorMessage: {
    fontFamily: typography.fontFamily,
    fontSize: 14,
    lineHeight: 20,
    color: colors.onSurfaceVariant,
    marginTop: 8,
  },
  retryCta: {
    marginTop: 20,
  },
  signOutButton: {
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.error,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 10,
  },
  signOutButtonText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 15,
    color: colors.error,
  },
});

export default App;
