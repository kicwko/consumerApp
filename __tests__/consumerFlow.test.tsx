/**
 * @format
 */

import React from 'react';
import { Alert, Image, Text, TextInput, TouchableOpacity } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import App from '../App';
import { AgentSelectionTab } from '../src/screens/tabs/AgentSelectionTab';
import { AddressFormModal } from '../src/components/AddressFormModal';
import { BlockedStatusScreen } from '../src/screens/BlockedStatusScreen';
import { HomeScreen } from '../src/screens/HomeScreen';
import { NearbyAgentsMap } from '../src/components/NearbyAgentsMap';
import { OrderProgressTab } from '../src/screens/tabs/OrderProgressTab';
import { OrdersTab } from '../src/screens/tabs/OrdersTab';
import { ProfileFormScreen } from '../src/screens/ProfileFormScreen';
import { SettingsTab } from '../src/screens/tabs/SettingsTab';
import { SignInScreen } from '../src/screens/SignInScreen';
import {
  doesAgentProvideServices,
  formatDobToIso,
  formatIsoToDob,
  getAgentServiceMatch,
  getAgents,
  getCustomerData,
  getLoginMethod,
  getServiceCategories,
  isAgentActiveAndOnDuty,
  isCustomerBlocked,
  isCustomerNew,
  MAX_SAVED_ADDRESSES,
  normalizeMobileNumber,
  reverseGeocode,
  updateCustomerData,
  type AgentRecord,
} from '../src/services/consumerApi';
import {
  clearHomeMemoryCache,
  loadCachedHomeCategories,
} from '../src/services/homeCacheService';
import type { User } from '../src/services/firebaseAuth';

const mockAsyncStorageMap = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (key: string) => mockAsyncStorageMap.get(key) ?? null),
  setItem: jest.fn(async (key: string, value: string) => {
    mockAsyncStorageMap.set(key, value);
  }),
  removeItem: jest.fn(async (key: string) => {
    mockAsyncStorageMap.delete(key);
  }),
}));

const mockSignOutUser = jest.fn(async () => { });
const mockUpdateDisplayName = jest.fn(async (_name: string) => { });
const mockSendPhoneOtp = jest.fn();
const mockConfirmPhoneOtp = jest.fn();
const mockSignInWithGoogleIdToken = jest.fn();
const mockLaunchCamera = jest.fn();
let mockAuthCallback: ((user: User | null) => void) | null = null;

jest.mock('react-native-image-picker', () => ({
  launchCamera: (options: unknown) => mockLaunchCamera(options),
}));

jest.mock('../src/services/firebaseAuth', () => ({
  subscribeToAuthState: (callback: (user: User | null) => void) => {
    mockAuthCallback = callback;
    callback(null);
    return () => {
      mockAuthCallback = null;
    };
  },
  signOutUser: () => mockSignOutUser(),
  updateUserDisplayName: (name: string) => mockUpdateDisplayName(name),
  sendPhoneOtp: (phone: string) => mockSendPhoneOtp(phone),
  confirmPhoneOtp: (confirmation: unknown, code: string) =>
    mockConfirmPhoneOtp(confirmation, code),
  signInWithGoogleIdToken: (idToken: string) =>
    mockSignInWithGoogleIdToken(idToken),
}));

jest.mock('../src/services/googleAuth', () => ({
  configureGoogleSignIn: () => { },
  signInWithGoogle: async () => ({ status: 'cancelled' }),
}));

jest.mock('../src/services/locationService', () => ({
  getCurrentLocation: async () => ({ latitude: 28.4421, longitude: 77.0932 }),
  formatCoordinates: ({ latitude, longitude }: { latitude: number; longitude: number }) =>
    `Near ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`,
}));

jest.mock('react-native-safe-area-context', () => {
  const actual = jest.requireActual('react-native-safe-area-context');
  return {
    ...actual,
    SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  };
});

jest.mock('../src/services/profileService', () => ({
  isProfileComplete: async () => false,
  saveProfile: async () => { },
  getProfile: async () => null,
}));

const initialMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function makeUser(overrides: Partial<User>): User {
  return {
    uid: 'firebase-uid-123',
    displayName: null,
    email: null,
    phoneNumber: null,
    photoURL: null,
    providerData: [],
    getIdToken: async () => 'firebase-id-token-abc',
    ...overrides,
  } as unknown as User;
}

describe('consumerApi helpers and endpoints', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    clearHomeMemoryCache();
    mockAsyncStorageMap.clear();
    jest.clearAllMocks();
  });

  it('normalizes phone numbers and DOB formats', () => {
    expect(normalizeMobileNumber('+91 98765 43210')).toBe('9876543210');
    expect(normalizeMobileNumber('09876543210')).toBe('9876543210');
    expect(normalizeMobileNumber('9876543210')).toBe('9876543210');

    expect(formatDobToIso('14/08/1994')).toBe('1994-08-14');
    expect(formatIsoToDob('1994-08-14')).toBe('14/08/1994');
  });

  it('detects login method from providerData', () => {
    const mobileUser = makeUser({
      phoneNumber: '+919876543210',
      providerData: [{ providerId: 'phone' }] as User['providerData'],
    });
    const googleUser = makeUser({
      email: 'rohit@example.com',
      providerData: [{ providerId: 'google.com' }] as User['providerData'],
    });
    expect(getLoginMethod(mobileUser)).toBe('mobile');
    expect(getLoginMethod(googleUser)).toBe('google');
  });

  it('parses blocked and new responses from getCustomerData with auth headers', async () => {
    const blockedFetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        exists: true,
        isPresent: true,
        customerStatus: 'Blocked',
        comment: 'Pending society verification dues',
        consumerID: 'KWK-CONS-2026-1',
        data: {
          consumerID: 'KWK-CONS-2026-1',
          customerStatus: 'Blocked',
          comment: 'Pending society verification dues',
        },
      }),
    }));
    globalThis.fetch = blockedFetch as unknown as typeof fetch;

    const mobileUser = makeUser({
      phoneNumber: '+919876543210',
      providerData: [{ providerId: 'phone' }] as User['providerData'],
    });
    const blocked = await getCustomerData(mobileUser);
    expect(isCustomerBlocked(blocked)).toBe(true);
    expect(isCustomerNew(blocked)).toBe(false);
    expect(blocked.comment).toBe('Pending society verification dues');

    const [getUrl, getOptions] = blockedFetch.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(getUrl).toBe(
      'https://kweecko.com/api/consumers/getCustomerData?mobileNumber=9876543210',
    );
    expect((getOptions.headers as Record<string, string>).Authorization).toBe(
      'Bearer firebase-id-token-abc',
    );
    expect(
      (getOptions.headers as Record<string, string>)['x-firebase-token'],
    ).toBe('firebase-id-token-abc');

    globalThis.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        exists: false,
        isPresent: false,
      }),
    })) as unknown as typeof fetch;

    const googleUser = makeUser({
      email: 'new@example.com',
      providerData: [{ providerId: 'google.com' }] as User['providerData'],
    });
    const fresh = await getCustomerData(googleUser);
    expect(isCustomerBlocked(fresh)).toBe(false);
    expect(isCustomerNew(fresh)).toBe(true);
  });

  it('submits updateCustomerData with Bearer token and expected JSON body', async () => {
    const fetchMock = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        message: 'Customer data updated successfully.',
        data: { consumerID: 'KWK-CONS-2026-2', name: 'Rohit Sharma' },
      }),
    }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const user = makeUser({
      phoneNumber: '+919876543210',
      providerData: [{ providerId: 'phone' }] as User['providerData'],
    });

    await updateCustomerData(user, {
      name: 'Rohit Sharma',
      email: 'rohit@example.com',
      mobileNumber: '9876543210',
      gender: 'Male',
      dateOfBirth: '1994-08-14',
      location: { address: 'Palm Heights, HSR Layout', lat: 12.9, long: 77.6 },
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://kweecko.com/api/consumers/updateCustomerData');
    expect(options.method).toBe('PUT');
    expect((options.headers as Record<string, string>).Authorization).toBe(
      'Bearer firebase-id-token-abc',
    );
    expect(
      (options.headers as Record<string, string>)['x-firebase-token'],
    ).toBe('firebase-id-token-abc');
  });
});

describe('BlockedStatusScreen', () => {
  it('displays blocked status and comment', async () => {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <BlockedStatusScreen
          status="Blocked"
          comment="Violation of society gate policy"
          consumerID="KWK-CONS-2026-99"
        />,
      );
    });

    const texts = renderer.root
      .findAllByType(Text)
      .map(node => node.props.children)
      .flat()
      .join(' ');
    expect(texts).toContain('BLOCKED');
    expect(texts).toContain('Violation of society gate policy');
    expect(texts).toContain('KWK-CONS-2026-99');
  });
});

describe('ProfileFormScreen prefill & lock rules', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    clearHomeMemoryCache();
    mockAsyncStorageMap.clear();
    jest.clearAllMocks();
  });

  it('prefills and disables mobile number when logged in with Mobile number', async () => {
    const mobileUser = makeUser({
      phoneNumber: '+919876543210',
      providerData: [{ providerId: 'phone' }] as User['providerData'],
    });

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={initialMetrics}>
          <ProfileFormScreen user={mobileUser} onComplete={jest.fn()} />
        </SafeAreaProvider>,
      );
    });

    const inputs = renderer.root.findAllByType(TextInput);
    const emailInput = inputs.find(i => i.props.keyboardType === 'email-address');
    const mobileInput = inputs.find(i => i.props.keyboardType === 'phone-pad');

    expect(mobileInput?.props.value).toBe('+919876543210');
    expect(mobileInput?.props.editable).toBe(false);
    expect(emailInput?.props.editable).toBe(true);
  });

  it('prefills and disables email when logged in with Google', async () => {
    const googleUser = makeUser({
      displayName: 'Rohit Sharma',
      email: 'rohit.sharma@gmail.com',
      providerData: [{ providerId: 'google.com' }] as User['providerData'],
    });

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={initialMetrics}>
          <ProfileFormScreen user={googleUser} onComplete={jest.fn()} />
        </SafeAreaProvider>,
      );
    });

    const inputs = renderer.root.findAllByType(TextInput);
    const emailInput = inputs.find(i => i.props.keyboardType === 'email-address');
    const mobileInput = inputs.find(i => i.props.keyboardType === 'phone-pad');

    expect(emailInput?.props.value).toBe('rohit.sharma@gmail.com');
    expect(emailInput?.props.editable).toBe(false);
    expect(mobileInput?.props.editable).toBe(true);
  });

  it('hides Complete Profile CTA until required details & GPS lat/long are entered, caps mobile to 10 digits, and submits', async () => {
    const fetchMock = jest.fn(async (url: string) => {
      if (String(url).includes('/api/location/geocode')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: {
              address: '27th Main Rd, HSR Layout',
            },
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          message: 'Customer data updated successfully.',
          data: { name: 'Rohit Sharma' },
        }),
      };
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const googleUser = makeUser({
      displayName: 'Rohit Sharma',
      email: 'rohit.sharma@gmail.com',
      providerData: [{ providerId: 'google.com' }] as User['providerData'],
    });
    const onComplete = jest.fn();

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={initialMetrics}>
          <ProfileFormScreen user={googleUser} onComplete={onComplete} />
        </SafeAreaProvider>,
      );
    });

    const findSubmitBtn = () =>
      renderer.root
        .findAllByType(TouchableOpacity)
        .find(t =>
          t
            .findAllByType(Text)
            .some(txt => txt.props.children === 'Complete Profile'),
        );

    // Complete Profile CTA must stay hidden until all required fields & Lat/Long exist
    expect(findSubmitBtn()).toBeUndefined();
    expect(
      renderer.root.findAll(n => n.props?.testID === 'profile-incomplete-hint')
        .length,
    ).toBeGreaterThan(0);

    const inputs = renderer.root.findAllByType(TextInput);
    const mobileInput = inputs.find(i => i.props.keyboardType === 'phone-pad')!;
    const dobInput = inputs.find(i => i.props.placeholder === 'DD/MM/YYYY')!;
    const societyInput = inputs.find(
      i => i.props.placeholder === 'e.g. Prestige Lakeview, Flat 402',
    )!;

    // Mobile input restricts to max 10 digits
    expect(mobileInput.props.maxLength).toBe(10);
    await ReactTestRenderer.act(async () => {
      mobileInput.props.onChangeText('9876543210999');
    });
    expect(
      renderer.root
        .findAllByType(TextInput)
        .find(i => i.props.keyboardType === 'phone-pad')?.props.value,
    ).toBe('9876543210');

    const malePill = renderer.root
      .findAllByType(TouchableOpacity)
      .find(t =>
        t.findAllByType(Text).some(txt => txt.props.children === 'Male'),
      )!;

    await ReactTestRenderer.act(async () => {
      dobInput.props.onChangeText('14081994');
      malePill.props.onPress();
      societyInput.props.onChangeText('Palm Heights, Tower B - 804');
    });

    // Still hidden before GPS lat/long & address are resolved
    expect(findSubmitBtn()).toBeUndefined();

    // Detect GPS & reverse-geocode street address
    await ReactTestRenderer.act(async () => {
      await renderer.root
        .find(n => n.props?.testID === 'profile-detect-gps-btn')
        .props.onPress();
    });

    const submitBtn = findSubmitBtn();
    expect(submitBtn).toBeDefined();

    await ReactTestRenderer.act(async () => {
      await submitBtn!.props.onPress();
    });

    const updateCall = fetchMock.mock.calls.find(call =>
      String(call[0]).includes('/api/consumers/updateCustomerData'),
    )!;
    const body = JSON.parse(
      (updateCall as unknown as [string, RequestInit])[1].body as string,
    );
    expect(body).toEqual({
      name: 'Rohit Sharma',
      email: 'rohit.sharma@gmail.com',
      mobileNumber: '9876543210',
      gender: 'Male',
      dateOfBirth: '1994-08-14',
      location: {
        address: 'Palm Heights, Tower B - 804, 27th Main Rd, HSR Layout',
        lat: 28.4421,
        long: 77.0932,
      },
    });
    expect(onComplete).toHaveBeenCalledWith('Rohit Sharma');
  });

  it('defaults gender to Male, opens front camera for selfie, and uses 316deg gradient CTA', async () => {
    const fetchMock = jest.fn(async (url: string) => {
      if (String(url).includes('/api/location/geocode')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: { address: 'HSR Layout, Bengaluru' },
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          message: 'Customer data updated successfully.',
          data: { name: 'Rohit Sharma' },
        }),
      };
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    mockLaunchCamera.mockResolvedValueOnce({
      assets: [
        {
          uri: 'file:///tmp/selfie.jpg',
          type: 'image/jpeg',
          base64: 'ZmFrZS1zZWxmaWU=',
        },
      ],
    });

    const mobileUser = makeUser({
      phoneNumber: '+919876543210',
      providerData: [{ providerId: 'phone' }] as User['providerData'],
    });

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={initialMetrics}>
          <ProfileFormScreen user={mobileUser} onComplete={jest.fn()} />
        </SafeAreaProvider>,
      );
    });

    // Click change pic camera icon to open front camera
    const changePicBtn = renderer.root.find(
      node => node.props?.testID === 'change-pic-camera-btn',
    );
    await ReactTestRenderer.act(async () => {
      await changePicBtn.props.onPress();
    });

    expect(mockLaunchCamera).toHaveBeenCalledWith(
      expect.objectContaining({
        mediaType: 'photo',
        cameraType: 'front',
      }),
    );

    const avatarImg = renderer.root
      .findAllByType(Image)
      .find(img => img.props.source?.uri === 'file:///tmp/selfie.jpg');
    expect(avatarImg).toBeTruthy();

    // Fill remaining required fields + detect GPS without touching Gender (Male is default)
    const inputs = renderer.root.findAllByType(TextInput);
    const nameInput = inputs.find(
      i => i.props.placeholder === 'Enter your official name',
    )!;
    const emailInput = inputs.find(i => i.props.keyboardType === 'email-address')!;
    const dobInput = inputs.find(i => i.props.placeholder === 'DD/MM/YYYY')!;
    const societyInput = inputs.find(
      i => i.props.placeholder === 'e.g. Prestige Lakeview, Flat 402',
    )!;

    await ReactTestRenderer.act(async () => {
      nameInput.props.onChangeText('Rohit Sharma');
      emailInput.props.onChangeText('rohit@example.com');
      dobInput.props.onChangeText('14081994');
      societyInput.props.onChangeText('Palm Heights');
      await renderer.root
        .find(n => n.props?.testID === 'profile-detect-gps-btn')
        .props.onPress();
    });

    const submitBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find(t =>
        t.findAllByType(Text).some(txt => txt.props.children === 'Complete Profile'),
      )!;
    const flatStyle = Object.assign(
      {},
      ...[submitBtn.props.style].flat().filter(Boolean),
    );
    expect(flatStyle.backgroundImage).toBe(
      'linear-gradient(316deg, #4555dc, #0eb4a7)',
    );

    await ReactTestRenderer.act(async () => {
      await submitBtn.props.onPress();
    });

    const updateCall = fetchMock.mock.calls.find(call =>
      String(call[0]).includes('/api/consumers/updateCustomerData'),
    )!;
    const body = JSON.parse(
      (updateCall as unknown as [string, RequestInit])[1].body as string,
    );
    expect(body.gender).toBe('Male');
    expect(body.photo).toBe('data:image/jpeg;base64,ZmFrZS1zZWxmaWU=');
    expect(body.location.lat).toBe(28.4421);
    expect(body.location.long).toBe(77.0932);
  });
});

describe('App post-login routing via getCustomerData', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    clearHomeMemoryCache();
    mockAsyncStorageMap.clear();
    jest.clearAllMocks();
  });

  it('routes blocked users to BlockedStatusScreen with comment', async () => {
    globalThis.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        exists: true,
        customerStatus: 'Blocked',
        comment: 'Blocked by society admin',
      }),
    })) as unknown as typeof fetch;

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(<App />);
    });

    await ReactTestRenderer.act(async () => {
      mockAuthCallback?.(
        makeUser({
          phoneNumber: '+919876543210',
          providerData: [{ providerId: 'phone' }] as User['providerData'],
        }),
      );
      await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
    });

    const texts = renderer.root
      .findAllByType(Text)
      .map(node => node.props.children)
      .flat()
      .join(' ');
    expect(texts).toContain('Account Access Restricted');
    expect(texts).toContain('Blocked by society admin');
  });

  it('routes new users to ProfileFormScreen', async () => {
    globalThis.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        exists: false,
        isPresent: false,
      }),
    })) as unknown as typeof fetch;

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(<App />);
    });

    await ReactTestRenderer.act(async () => {
      mockAuthCallback?.(
        makeUser({
          email: 'fresh@example.com',
          providerData: [{ providerId: 'google.com' }] as User['providerData'],
        }),
      );
      await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
    });

    const texts = renderer.root
      .findAllByType(Text)
      .map(node => node.props.children)
      .flat()
      .join(' ');
    expect(texts).toContain('Welcome to Kweecko!');
  });
});

describe('SignInScreen 10-digit validation and loading screen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('restricts mobile input to 10 digits and blocks invalid lengths', async () => {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(<SignInScreen onBack={jest.fn()} />);
    });

    const phoneInput = renderer.root
      .findAllByType(TextInput)
      .find(i => i.props.placeholder === '10-digit mobile number')!;
    const sendOtpBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find(t =>
        t.findAllByType(Text).some(txt => txt.props.children === 'Send OTP'),
      )!;

    await ReactTestRenderer.act(async () => {
      phoneInput.props.onChangeText('98a765-432');
    });
    expect(
      renderer.root
        .findAllByType(TextInput)
        .find(i => i.props.placeholder === '10-digit mobile number')?.props.value,
    ).toBe('98765432');

    await ReactTestRenderer.act(async () => {
      await sendOtpBtn.props.onPress();
    });
    expect(mockSendPhoneOtp).not.toHaveBeenCalled();

    const texts = renderer.root
      .findAllByType(Text)
      .map(n => n.props.children)
      .flat()
      .join(' ');
    expect(texts).toContain('Please enter a valid 10-digit mobile number.');

    await ReactTestRenderer.act(async () => {
      phoneInput.props.onChangeText('9876543210999');
    });
    expect(
      renderer.root
        .findAllByType(TextInput)
        .find(i => i.props.placeholder === '10-digit mobile number')?.props.value,
    ).toBe('9876543210');

    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });
  });

  it('shows full-screen loading overlay when Sign-In CTA is clicked', async () => {
    let resolveOtp!: (val: unknown) => void;
    mockSendPhoneOtp.mockImplementation(
      () =>
        new Promise(resolve => {
          resolveOtp = resolve;
        }),
    );

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(<SignInScreen onBack={jest.fn()} />);
    });

    const phoneInput = renderer.root
      .findAllByType(TextInput)
      .find(i => i.props.placeholder === '10-digit mobile number')!;
    const sendOtpBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find(t =>
        t.findAllByType(Text).some(txt => txt.props.children === 'Send OTP'),
      )!;

    await ReactTestRenderer.act(async () => {
      phoneInput.props.onChangeText('9876543210');
    });

    await ReactTestRenderer.act(async () => {
      sendOtpBtn.props.onPress();
    });

    expect(
      renderer.root.findAll(
        node => node.props?.testID === 'signin-loading-screen',
      ).length,
    ).toBeGreaterThan(0);

    let resolveVerify!: (val: unknown) => void;
    mockConfirmPhoneOtp.mockImplementation(
      () =>
        new Promise(resolve => {
          resolveVerify = resolve;
        }),
    );

    await ReactTestRenderer.act(async () => {
      resolveOtp({ confirm: jest.fn() });
    });

    expect(
      renderer.root.findAll(
        node => node.props?.testID === 'signin-loading-screen',
      ).length,
    ).toBe(0);

    const otpInput = renderer.root
      .findAllByType(TextInput)
      .find(i => i.props.placeholder === '000000')!;
    const verifyBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find(t =>
        t
          .findAllByType(Text)
          .some(txt => txt.props.children === 'Verify & Sign In'),
      )!;

    await ReactTestRenderer.act(async () => {
      otpInput.props.onChangeText('123456');
    });
    await ReactTestRenderer.act(async () => {
      verifyBtn.props.onPress();
    });

    const loadingTexts = renderer.root
      .findAllByType(Text)
      .map(n => n.props.children)
      .flat()
      .join(' ');
    expect(loadingTexts).toContain('Signing you in...');

    await ReactTestRenderer.act(async () => {
      resolveVerify({});
    });

    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });
  });
});

describe('HomeScreen services from DB & common header/footer', () => {
  const originalFetch = globalThis.fetch;

  const sampleDbCategories = [
    {
      _id: 'cat-elec',
      name: 'Electrician',
      code: 'ELEC-01',
      icon: '⚡',
      fleetCount: 540,
      sla: 'Instant (< 7 Mins)',
      mode: 'INSTANT',
      basePrice: '₹199 Base',
      price: 199,
      status: 'Active',
      isActive: true,
      surge: 'HIGH',
      subCategories: [
        {
          id: 'sub-elec-01',
          name: 'Fan Installation / Removal',
          code: 'ELEC-FAN',
          icon: '🌀',
          description: 'Ceiling and wall fan mounting',
          basePrice: '₹149 Base',
          price: 149,
          sla: 'Instant (< 7 Mins)',
          mode: 'INSTANT',
          skills: ['Ceiling Fan'],
          isActive: true,
        },
        {
          id: 'sub-elec-02',
          name: 'Light & Chandelier Changes',
          code: 'ELEC-LGT',
          icon: '💡',
          description: 'LED panel and chandelier fitting',
          basePrice: '₹99 Base',
          price: 99,
          sla: 'Instant (< 7 Mins)',
          mode: 'INSTANT',
          skills: ['LED Lights'],
          isActive: true,
        },
      ],
    },
    {
      _id: 'cat-cook',
      name: 'Daily Cook',
      code: 'COOK-05',
      icon: '🍳',
      fleetCount: 310,
      sla: 'Scheduled Slots (Daily/Weekly)',
      mode: 'SCHEDULED',
      basePrice: '₹4,500 / mo',
      price: 4500,
      status: 'Active',
      isActive: true,
      surge: 'NORMAL',
      subCategories: [
        {
          id: 'sub-cook-01',
          name: 'North Indian 2 Meals Prep',
          code: 'COOK-NIN',
          icon: '🍲',
          description: 'Lunch and dinner home prep',
          basePrice: '₹4,500 / mo',
          price: 4500,
          sla: 'Scheduled Slots',
          mode: 'SCHEDULED',
          skills: ['Roti Making'],
          isActive: true,
        },
      ],
    },
    {
      _id: 'cat-care',
      name: 'Elder & Child Companion Care',
      code: 'CARE-08',
      icon: '👵',
      fleetCount: 118,
      sla: 'Monthly Retainer Dedicated',
      mode: 'SCHEDULED',
      basePrice: '₹6,000 / mo',
      price: 6000,
      status: 'Active',
      isActive: true,
      surge: 'NORMAL',
      subCategories: [
        {
          id: 'sub-care-01',
          name: 'Elder Walking & Mobility Assist',
          code: 'CARE-WLK',
          icon: '👵',
          description: 'Evening society walk & escorting',
          basePrice: '₹6,000 / mo',
          price: 6000,
          sla: 'Monthly Retainer Dedicated',
          mode: 'SCHEDULED',
          skills: ['Wheelchair Assist'],
          isActive: true,
        },
      ],
    },
  ];

  afterEach(() => {
    globalThis.fetch = originalFetch;
    clearHomeMemoryCache();
    mockAsyncStorageMap.clear();
    jest.clearAllMocks();
  });

  it('fetches parent and child services via getServiceCategories', async () => {
    const fetchMock = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        count: sampleDbCategories.length,
        data: sampleDbCategories,
      }),
    }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const result = await getServiceCategories();
    expect(fetchMock).toHaveBeenCalledWith(
      'https://kweecko.com/api/categories',
      expect.objectContaining({ method: 'GET' }),
    );
    expect(result).toHaveLength(3);
    expect(result[0].name).toBe('Electrician');
    expect(result[0].subCategories).toHaveLength(2);
  });

  it('renders DB services, opens child sheet, selects services, and keeps common header & footer across tabs', async () => {
    globalThis.fetch = jest.fn(async (url: string) => {
      if (String(url).includes('/api/orders')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: [],
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          count: sampleDbCategories.length,
          data: sampleDbCategories,
        }),
      };
    }) as unknown as typeof fetch;

    const activeUser = makeUser({
      displayName: 'Rohit Sharma',
      email: 'rohit@example.com',
      providerData: [{ providerId: 'google.com' }] as User['providerData'],
    });

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={initialMetrics}>
          <HomeScreen
            user={activeUser}
            customer={{
              consumerID: 'KWK-CONS-2026-5',
              name: 'Rohit Sharma',
              email: 'rohit@example.com',
              mobileNumber: '9876543210',
              customerStatus: 'Active',
              location: { address: 'Palm Heights, Tower B - 804' },
            }}
          />
        </SafeAreaProvider>,
      );
      await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
    });

    // Common header and footer are mounted
    expect(
      renderer.root.findAll(n => n.props?.testID === 'common-app-header').length,
    ).toBeGreaterThan(0);
    expect(
      renderer.root.findAll(n => n.props?.testID === 'common-app-footer').length,
    ).toBeGreaterThan(0);

    // Parent services and customer address from DB are rendered
    const homeText = renderer.root
      .findAllByType(Text)
      .map(n => n.props.children)
      .flat()
      .join(' ');
    expect(homeText).toContain('Palm Heights, Tower B - 804');
    expect(homeText).toContain('Electrician');
    expect(homeText).toContain('Daily Cook');
    expect(homeText).toContain('Elder & Child Companion Care');

    // Inline sub-services list below category cards is removed (popup only)
    expect(
      renderer.root.findAll(n => n.props?.testID === 'inline-subservices-panel')
        .length,
    ).toBe(0);

    // Tap Daily Cook parent card to open SubServiceSheet
    const cookCard = renderer.root.find(
      n => n.props?.testID === 'parent-service-COOK-05',
    );
    await ReactTestRenderer.act(async () => {
      cookCard.props.onPress();
    });

    expect(
      renderer.root.findAll(n => n.props?.testID === 'subservice-sheet-container')
        .length,
    ).toBeGreaterThan(0);

    // Select child service inside sheet
    const cookSub = renderer.root.find(
      n => n.props?.testID === 'sheet-subservice-COOK-NIN',
    );
    await ReactTestRenderer.act(async () => {
      cookSub.props.onPress();
    });

    // Close sheet and verify floating summary bar shows selected service
    const closeBtn = renderer.root.find(
      n => n.props?.testID === 'subservice-sheet-close',
    );
    await ReactTestRenderer.act(async () => {
      closeBtn.props.onPress();
    });

    expect(
      renderer.root.findAll(n => n.props?.testID === 'floating-summary-bar')
        .length,
    ).toBeGreaterThan(0);

    // Tap Clear button in floating summary bar to clear all selections
    const clearBtn = renderer.root.find(
      n => n.props?.testID === 'floating-clear-btn',
    );
    await ReactTestRenderer.act(async () => {
      clearBtn.props.onPress();
    });
    expect(
      renderer.root.findAll(n => n.props?.testID === 'floating-summary-bar')
        .length,
    ).toBe(0);

    // Switch to Orders tab and confirm common header & footer stay present
    const ordersTabBtn = renderer.root.find(
      n => n.props?.testID === 'footer-tab-orders',
    );
    await ReactTestRenderer.act(async () => {
      ordersTabBtn.props.onPress();
      await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
    });

    expect(
      renderer.root.findAll(n => n.props?.testID === 'common-app-header').length,
    ).toBeGreaterThan(0);
    expect(
      renderer.root.findAll(n => n.props?.testID === 'common-app-footer').length,
    ).toBeGreaterThan(0);
    expect(
      renderer.root.findAll(n => n.props?.testID === 'orders-empty-state').length,
    ).toBeGreaterThan(0);

    // Switch to Settings tab and verify DB profile & common header/footer
    const settingsTabBtn = renderer.root.find(
      n => n.props?.testID === 'footer-tab-settings',
    );
    await ReactTestRenderer.act(async () => {
      settingsTabBtn.props.onPress();
    });

    expect(
      renderer.root.findAll(n => n.props?.testID === 'common-app-header').length,
    ).toBeGreaterThan(0);
    expect(
      renderer.root.findAll(n => n.props?.testID === 'common-app-footer').length,
    ).toBeGreaterThan(0);
    const settingsText = renderer.root
      .findAllByType(Text)
      .map(n => n.props.children)
      .flat()
      .join(' ');
    expect(settingsText).toContain('KWK-CONS-2026-5');
    expect(settingsText).toContain('Rohit Sharma');

    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });
  });

  it('navigates to AgentSelectionTab on Proceed and shows only Active, On-Duty agents providing selected services', async () => {
    const sampleDbAgents: AgentRecord[] = [
      {
        _id: 'agent-active-onduty-elec',
        agentId: 'KWK-AGNT-8800313434',
        fullName: 'swapnil srivastava',
        userType: 'partner',
        role: 'Electrician',
        service: 'Electrician',
        status: 'Active',
        availability: true,
        availabilty: true,
        expYears: '1 - 2 Yrs',
        rating: 4.9,
        reviews: 42,
        cluster: 'Dadri Hub',
        verified: 'Verified',
        photo: '/uploads/agent1/profile.jpg',
        livelocation: { lat: 28.6136, long: 77.4237 },
        selectedCategories: [
          {
            categoryId: 'cat-elec',
            categoryName: 'Electrician',
            price: 199,
            subCategories: [
              {
                subCategoryId: 'sub-elec-01',
                name: 'Fan Installation / Removal',
                price: 149,
                selected: true,
              },
            ],
          },
        ],
      },
      {
        _id: 'agent-offduty-elec',
        agentId: 'KWK-AGNT-1111111111',
        fullName: 'Offduty Electrician',
        userType: 'partner',
        role: 'Electrician',
        service: 'Electrician',
        status: 'Active',
        availability: false,
        availabilty: false,
        selectedCategories: [
          {
            categoryId: 'cat-elec',
            categoryName: 'Electrician',
            price: 199,
            subCategories: [
              {
                subCategoryId: 'sub-elec-01',
                name: 'Fan Installation / Removal',
                price: 149,
                selected: true,
              },
            ],
          },
        ],
      },
      {
        _id: 'agent-pending-elec',
        agentId: 'KWK-AGNT-2222222222',
        fullName: 'Pending Electrician',
        userType: 'partner',
        role: 'Electrician',
        service: 'Electrician',
        status: 'Pending',
        availability: true,
        availabilty: true,
        selectedCategories: [
          {
            categoryId: 'cat-elec',
            categoryName: 'Electrician',
            price: 199,
            subCategories: [
              {
                subCategoryId: 'sub-elec-01',
                name: 'Fan Installation / Removal',
                price: 149,
                selected: true,
              },
            ],
          },
        ],
      },
      {
        _id: 'agent-active-cook',
        agentId: 'KWK-AGNT-3333333333',
        fullName: 'Active Cook Only',
        userType: 'partner',
        role: 'Daily Cook',
        service: 'Daily Cook',
        status: 'Active',
        availability: true,
        availabilty: true,
        selectedCategories: [
          {
            categoryId: 'cat-cook',
            categoryName: 'Daily Cook',
            price: 4500,
            subCategories: [
              {
                subCategoryId: 'sub-cook-01',
                name: 'North Indian 2 Meals Prep',
                price: 4500,
                selected: true,
              },
            ],
          },
        ],
      },
    ];

    // Unit checks on matching helpers
    expect(isAgentActiveAndOnDuty(sampleDbAgents[0])).toBe(true);
    expect(isAgentActiveAndOnDuty(sampleDbAgents[1])).toBe(false);
    expect(isAgentActiveAndOnDuty(sampleDbAgents[2])).toBe(false);
    expect(
      doesAgentProvideServices(sampleDbAgents[0], [
        {
          categoryId: 'cat-elec',
          categoryName: 'Electrician',
          subCategory: {
            id: 'sub-elec-01',
            name: 'Fan Installation / Removal',
            price: 149,
          },
        },
      ]),
    ).toBe(true);
    expect(
      doesAgentProvideServices(sampleDbAgents[3], [
        {
          categoryId: 'cat-elec',
          categoryName: 'Electrician',
          subCategory: {
            id: 'sub-elec-01',
            name: 'Fan Installation / Removal',
            price: 149,
          },
        },
      ]),
    ).toBe(false);

    let orderPollCount = 0;
    let currentOrderStatus = 'Pending';
    let currentPaymentStatus = 'Pending';

    globalThis.fetch = jest.fn(async (url: string, options?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/users')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            count: sampleDbAgents.length,
            data: sampleDbAgents,
          }),
        };
      }
      if (urlStr.endsWith('/api/orders') && options?.method === 'POST') {
        const body = JSON.parse(String(options.body || '{}'));
        return {
          ok: true,
          status: 201,
          json: async () => ({
            success: true,
            data: {
              _id: 'ord-mongo-1',
              orderId: 'KWK-ORD-2026-99001',
              agentId: body.agentId,
              agentName: body.agentName,
              taskTitle: body.taskTitle,
              totalPrice: body.totalPrice,
              status: 'Pending',
              paymentStatus: 'Pending',
            },
          }),
        };
      }
      if (urlStr.includes('/api/orders/ord-mongo-1') && options?.method === 'PUT') {
        const body = JSON.parse(String(options.body || '{}'));
        currentOrderStatus = body.status || 'In Transit';
        currentPaymentStatus = body.paymentStatus || 'Completed';
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: {
              _id: 'ord-mongo-1',
              orderId: 'KWK-ORD-2026-99001',
              agentId: 'KWK-AGNT-8800313434',
              agentName: 'swapnil srivastava',
              taskTitle: 'Fan Installation / Removal',
              totalPrice: 298,
              status: currentOrderStatus,
              paymentStatus: currentPaymentStatus,
            },
          }),
        };
      }
      if (urlStr.includes('/api/orders/ord-mongo-1')) {
        orderPollCount += 1;
        if (orderPollCount >= 1) {
          currentOrderStatus = 'Accepted';
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: {
              _id: 'ord-mongo-1',
              orderId: 'KWK-ORD-2026-99001',
              agentId: 'KWK-AGNT-8800313434',
              agentName: 'swapnil srivastava',
              taskTitle: 'Fan Installation / Removal',
              totalPrice: 298,
              status: currentOrderStatus,
              paymentStatus: currentPaymentStatus,
            },
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          count: sampleDbCategories.length,
          data: sampleDbCategories,
        }),
      };
    }) as unknown as typeof fetch;

    const fetchedAgents = await getAgents();
    expect(fetchedAgents).toHaveLength(4);

    const activeUser = makeUser({
      displayName: 'Rohit Sharma',
      email: 'rohit@example.com',
      providerData: [{ providerId: 'google.com' }] as User['providerData'],
    });

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={initialMetrics}>
          <HomeScreen
            user={activeUser}
            customer={{
              consumerID: 'KWK-CONS-2026-5',
              name: 'Rohit Sharma',
              email: 'rohit@example.com',
              mobileNumber: '9876543210',
              customerStatus: 'Active',
              location: {
                address: 'Palm Heights, Tower B - 804',
                lat: 28.61,
                long: 77.42,
              },
            }}
          />
        </SafeAreaProvider>,
      );
      await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
    });

    // Tap Electrician parent card to open SubServiceSheet popup and select Fan Installation
    const elecCard = renderer.root.find(
      n => n.props?.testID === 'parent-service-ELEC-01',
    );
    await ReactTestRenderer.act(async () => {
      elecCard.props.onPress();
    });

    const fanSubRow = renderer.root.find(
      n => n.props?.testID === 'sheet-subservice-ELEC-FAN',
    );
    await ReactTestRenderer.act(async () => {
      fanSubRow.props.onPress();
    });

    // Click Proceed inside popup sheet
    const proceedBtn = renderer.root.find(
      n => n.props?.testID === 'subservice-sheet-proceed',
    );
    await ReactTestRenderer.act(async () => {
      proceedBtn.props.onPress();
      await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
    });

    // Common header and footer stay mounted on Agent Selection page
    expect(
      renderer.root.findAll(n => n.props?.testID === 'common-app-header').length,
    ).toBeGreaterThan(0);
    expect(
      renderer.root.findAll(n => n.props?.testID === 'common-app-footer').length,
    ).toBeGreaterThan(0);

    // Only Swapnil Srivastava (Active + On Duty + provides Fan Installation) is shown
    expect(
      renderer.root.findAll(
        n => n.props?.testID === 'agent-card-KWK-AGNT-8800313434',
      ).length,
    ).toBeGreaterThan(0);
    expect(
      renderer.root.findAll(
        n => n.props?.testID === 'agent-card-KWK-AGNT-1111111111',
      ).length,
    ).toBe(0);
    expect(
      renderer.root.findAll(
        n => n.props?.testID === 'agent-card-KWK-AGNT-2222222222',
      ).length,
    ).toBe(0);
    expect(
      renderer.root.findAll(
        n => n.props?.testID === 'agent-card-KWK-AGNT-3333333333',
      ).length,
    ).toBe(0);

    const agentTexts = renderer.root
      .findAllByType(Text)
      .map(n => n.props.children)
      .flat()
      .join(' ');
    expect(agentTexts).toContain('Swapnil Srivastava');
    expect(agentTexts).not.toContain('Offduty Electrician');
    expect(agentTexts).not.toContain('Pending Electrician');
    expect(agentTexts).not.toContain('Active Cook Only');

    // Tap Select Agent button and verify BookingReviewTab opens with DB details
    const selectAgentBtn = renderer.root.find(
      n => n.props?.testID === 'select-agent-btn-KWK-AGNT-8800313434',
    );
    await ReactTestRenderer.act(async () => {
      selectAgentBtn.props.onPress();
    });
    expect(
      renderer.root.findAll(n => n.props?.testID === 'booking-review-screen')
        .length,
    ).toBeGreaterThan(0);

    // Common header and footer stay mounted on Review & Confirm Booking page
    expect(
      renderer.root.findAll(n => n.props?.testID === 'common-app-header').length,
    ).toBeGreaterThan(0);
    expect(
      renderer.root.findAll(n => n.props?.testID === 'common-app-footer').length,
    ).toBeGreaterThan(0);

    const reviewTexts = renderer.root
      .findAllByType(Text)
      .map(n => n.props.children)
      .flat()
      .join(' ');
    expect(reviewTexts).toContain('Review & Confirm Booking');
    expect(reviewTexts).toContain('Swapnil Srivastava');
    expect(reviewTexts).toContain('Fan Installation / Removal');
    expect(reviewTexts).toContain('Palm Heights');

    // Verify initial total is ₹149 and incrementing quantity updates total to ₹298
    const totalBefore = renderer.root.find(
      n => n.props?.testID === 'review-total-payable',
    );
    expect([totalBefore.props.children].flat().join('')).toBe('₹149');

    const incBtn = renderer.root.find(
      n => n.props?.testID === 'qty-increment-ELEC-FAN',
    );
    await ReactTestRenderer.act(async () => {
      incBtn.props.onPress();
    });

    const totalAfter = renderer.root.find(
      n => n.props?.testID === 'review-total-payable',
    );
    expect([totalAfter.props.children].flat().join('')).toBe('₹298');

    // Toggle entry note input and confirm booking
    const noteToggle = renderer.root.find(
      n => n.props?.testID === 'review-note-toggle',
    );
    await ReactTestRenderer.act(async () => {
      noteToggle.props.onPress();
    });
    const noteInput = renderer.root.find(
      n => n.props?.testID === 'review-note-input',
    );
    await ReactTestRenderer.act(async () => {
      noteInput.props.onChangeText('Ring bell 804');
    });

    jest.useFakeTimers();

    const checkoutBtn = renderer.root.find(
      n => n.props?.testID === 'review-confirm-checkout-btn',
    );
    await ReactTestRenderer.act(async () => {
      checkoutBtn.props.onPress();
      await Promise.resolve();
    });
    await ReactTestRenderer.act(async () => {
      await Promise.resolve();
    });

    // OrderProgressTab opens with common header & footer and creates order #KWK-ORD-2026-99001
    expect(
      renderer.root.findAll(n => n.props?.testID === 'order-progress-screen')
        .length,
    ).toBeGreaterThan(0);
    expect(
      renderer.root.findAll(n => n.props?.testID === 'common-app-header').length,
    ).toBeGreaterThan(0);
    expect(
      renderer.root.findAll(n => n.props?.testID === 'common-app-footer').length,
    ).toBeGreaterThan(0);

    // Go back & manual Refresh are disabled while Order Progress is running
    expect(
      renderer.root.findAll(n => n.props?.testID === 'order-check-agent-btn')
        .length,
    ).toBe(0);
    const homeFooterBtn = renderer.root.find(
      n => n.props?.testID === 'footer-tab-home',
    );
    expect(homeFooterBtn.props.disabled).toBe(true);
    expect(
      renderer.root.findAll(n => n.props?.testID === 'header-profile-btn')
        .length,
    ).toBe(0);
    const notifHeaderBtn = renderer.root.find(
      n => n.props?.testID === 'header-notifications-btn',
    );
    expect(notifHeaderBtn.props.disabled).toBe(true);

    // Advance 3s so automatic polling detects agent Accepted -> moves to Step 2 Pay ₹298
    await ReactTestRenderer.act(async () => {
      jest.advanceTimersByTime(3000);
      await Promise.resolve();
    });
    await ReactTestRenderer.act(async () => {
      await Promise.resolve();
    });

    const payBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find(t =>
        t.findAllByType(Text).some(txt => txt.props.children === 'Pay ₹298'),
      )!;
    expect(payBtn).toBeTruthy();

    // Start 10-second confirming payment timer
    await ReactTestRenderer.act(async () => {
      payBtn.props.onPress();
    });

    expect(
      renderer.root.findAll(n => n.props?.testID === 'payment-timer-box').length,
    ).toBeGreaterThan(0);

    // Advance 10 seconds (1s per tick) for payment confirmation timer
    for (let sec = 0; sec < 10; sec += 1) {
      await ReactTestRenderer.act(async () => {
        jest.advanceTimersByTime(1000);
      });
    }
    jest.useRealTimers();

    await ReactTestRenderer.act(async () => {
      await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
    });

    // Verify final step moved order to In Transit
    const progressTexts = renderer.root
      .findAllByType(Text)
      .map(n => n.props.children)
      .flat()
      .join(' ');
    expect(progressTexts).toContain('Order #KWK-ORD-2026-99001');
    expect(progressTexts).toContain('3. Order Created & Dispatched');
    expect(progressTexts).toContain('IN TRANSIT');
    expect(progressTexts).toContain('In Transit');

    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });
  });

  it('maintains Home & Settings API cache, skips API calls within 30s, and refreshes after 30s updating UI only on change', async () => {
    let nowMs = 1_700_000_000_000;
    const dateNowSpy = jest.spyOn(Date, 'now').mockImplementation(() => nowMs);
    let apiVersion = 1;
    const fetchMock = jest.fn(async (url: string) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/consumers/getCustomerData')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            exists: true,
            customerStatus: 'Active',
            data: {
              consumerID: 'KWK-CONS-2026-5',
              name: 'Rohit Sharma',
              location: {
                address:
                  apiVersion === 3
                    ? 'Skyline Towers, Flat 902'
                    : 'Palm Heights, Tower B - 804',
              },
            },
          }),
        };
      }
      const cats =
        apiVersion === 1
          ? sampleDbCategories
          : [
              ...sampleDbCategories,
              {
                _id: 'cat-plumb',
                name: 'Plumber',
                code: 'PLMB-02',
                icon: '🔧',
                fleetCount: 412,
                sla: 'Instant (< 7 Mins)',
                mode: 'INSTANT',
                basePrice: '₹179 Base',
                price: 179,
                status: 'Active',
                isActive: true,
                surge: 'NORMAL',
                subCategories: [],
              },
            ];
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          count: cats.length,
          data: cats,
        }),
      };
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const activeUser = makeUser({
      displayName: 'Rohit Sharma',
      email: 'rohit@example.com',
      providerData: [{ providerId: 'google.com' }] as User['providerData'],
    });

    // 1. Initial mount fetches and persists Home & Customer cache
    let renderer1!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer1 = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={initialMetrics}>
          <HomeScreen user={activeUser} />
        </SafeAreaProvider>,
      );
      await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
    });

    const cachedAfterFirstLoad = await loadCachedHomeCategories();
    expect(cachedAfterFirstLoad).toHaveLength(3);

    await ReactTestRenderer.act(async () => {
      renderer1.unmount();
    });

    // 2. Remount at +10s (< 30s) & switch Settings -> Home: uses cache with 0 API calls
    nowMs += 10_000;
    fetchMock.mockClear();

    let renderer2!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer2 = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={initialMetrics}>
          <HomeScreen user={activeUser} />
        </SafeAreaProvider>,
      );
      await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
    });

    const cachedText = renderer2.root
      .findAllByType(Text)
      .map(n => n.props.children)
      .flat()
      .join(' ');
    expect(cachedText).toContain('Electrician');
    expect(cachedText).toContain('Palm Heights, Tower B - 804');
    expect(fetchMock).not.toHaveBeenCalled();

    const settingsBtn = renderer2.root.find(
      n => n.props?.testID === 'footer-tab-settings',
    );
    await ReactTestRenderer.act(async () => {
      settingsBtn.props.onPress();
      await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
    });
    expect(fetchMock).not.toHaveBeenCalled();

    const homeIconBtn = renderer2.root.find(
      n => n.props?.testID === 'footer-tab-home',
    );
    await ReactTestRenderer.act(async () => {
      homeIconBtn.props.onPress();
      await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
    });
    expect(fetchMock).not.toHaveBeenCalled();

    // 3. Advance > 30s (+25s -> 35s total): switching to Settings calls getCustomerData only
    nowMs += 25_000;
    apiVersion = 3;
    fetchMock.mockClear();

    await ReactTestRenderer.act(async () => {
      settingsBtn.props.onPress();
      await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
    });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/consumers/getCustomerData'),
      expect.objectContaining({ method: 'GET' }),
    );
    expect(fetchMock).not.toHaveBeenCalledWith(
      'https://kweecko.com/api/categories',
      expect.anything(),
    );
    const settingsUpdatedText = renderer2.root
      .findAllByType(Text)
      .map(n => n.props.children)
      .flat()
      .join(' ');
    expect(settingsUpdatedText).toContain('Skyline Towers, Flat 902');

    // 4. Advance > 30s again and tap Home icon -> refreshes both categories & customer and updates UI
    nowMs += 35_000;
    fetchMock.mockClear();

    await ReactTestRenderer.act(async () => {
      homeIconBtn.props.onPress();
      await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
    });

    expect(fetchMock).toHaveBeenCalledWith(
      'https://kweecko.com/api/categories',
      expect.objectContaining({ method: 'GET' }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/consumers/getCustomerData'),
      expect.objectContaining({ method: 'GET' }),
    );

    const updatedText = renderer2.root
      .findAllByType(Text)
      .map(n => n.props.children)
      .flat()
      .join(' ');
    expect(updatedText).toContain('Plumber');
    expect(updatedText).toContain('Skyline Towers, Flat 902');

    const updatedCache = await loadCachedHomeCategories();
    expect(updatedCache).toHaveLength(4);

    dateNowSpy.mockRestore();
    await ReactTestRenderer.act(async () => {
      renderer2.unmount();
    });
  });

  it('renders NearbyAgentsMap with GPS tiles, zoom controls, non-overlapping pins, and fallback mode', async () => {
    const onSelectMapAgent = jest.fn();
    const onRefresh = jest.fn();

    const mappedAgents = [
      {
        agent: {
          _id: 'map-a1',
          agentId: 'KWK-AGNT-01',
          fullName: 'Swapnil Srivastava',
          livelocation: { lat: 28.6136, long: 77.4237 },
          cluster: 'Dadri Hub',
        },
        displayName: 'Swapnil Srivastava',
        firstName: 'Swapnil',
        distanceKm: 1.2,
        etaMins: 8,
        estimatePrice: 149,
        isVerified: true,
      },
      {
        agent: {
          _id: 'map-a2',
          agentId: 'KWK-AGNT-02',
          fullName: 'Amit Verma',
          livelocation: { lat: 28.6137, long: 77.4238 },
          cluster: 'Noida Ext',
        },
        displayName: 'Amit Verma',
        firstName: 'Amit',
        distanceKm: 1.3,
        etaMins: 8,
        estimatePrice: 199,
        isVerified: true,
      },
    ];

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <NearbyAgentsMap
          customer={{
            consumerID: 'KWK-CONS-1',
            location: { lat: 28.6139, long: 77.4235, address: 'Sec 16B' },
          }}
          shortCustomerLabel="You • Sec 16B"
          agents={mappedAgents}
          selectedAgentId={null}
          onSelectMapAgent={onSelectMapAgent}
          onRefresh={onRefresh}
        />,
      );
    });

    // GPS tiles layer and zoom controls render when coordinates exist
    expect(
      renderer.root.findAll(n => n.props?.testID === 'agent-map-tiles-layer')
        .length,
    ).toBeGreaterThan(0);
    const tileImages = renderer.root
      .findAllByType(Image)
      .filter(img =>
        String(img.props?.source?.uri ?? '').includes(
          'server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile',
        ),
      );
    expect(tileImages.length).toBeGreaterThan(0);

    // Non-overlapping pins: both agent pins stay clear of each other despite close GPS coords
    const pin1 = renderer.root.find(
      n => n.props?.testID === 'agent-map-pin-KWK-AGNT-01',
    );
    const pin2 = renderer.root.find(
      n => n.props?.testID === 'agent-map-pin-KWK-AGNT-02',
    );
    const style1 = Array.isArray(pin1.props.style)
      ? Object.assign({}, ...pin1.props.style.filter(Boolean))
      : pin1.props.style;
    const style2 = Array.isArray(pin2.props.style)
      ? Object.assign({}, ...pin2.props.style.filter(Boolean))
      : pin2.props.style;
    const separation =
      Math.abs(style1.left - style2.left) + Math.abs(style1.top - style2.top);
    expect(separation).toBeGreaterThan(20);

    // Tapping a pin calls onSelectMapAgent and zoom controls work
    await ReactTestRenderer.act(async () => {
      pin1.props.onPress();
    });
    expect(onSelectMapAgent).toHaveBeenCalledWith('map-a1');

    const zoomInBtn = renderer.root.find(
      n => n.props?.testID === 'agent-map-zoom-in',
    );
    await ReactTestRenderer.act(async () => {
      zoomInBtn.props.onPress();
    });

    const refreshBtn = renderer.root.find(
      n => n.props?.testID === 'agent-radar-refresh-btn',
    );
    await ReactTestRenderer.act(async () => {
      refreshBtn.props.onPress();
    });
    expect(onRefresh).toHaveBeenCalledTimes(1);

    // Without GPS coordinates, renders clean vector fallback without tile images
    await ReactTestRenderer.act(async () => {
      renderer.update(
        <NearbyAgentsMap
          customer={{
            consumerID: 'KWK-CONS-1',
            location: { address: 'Sec 16B' },
          }}
          shortCustomerLabel="You • Sec 16B"
          agents={[
            {
              ...mappedAgents[0],
              agent: { _id: 'map-a3', agentId: 'KWK-AGNT-03', cluster: 'Zone A' },
              distanceKm: null,
              etaMins: null,
            },
          ]}
          selectedAgentId={null}
          onSelectMapAgent={onSelectMapAgent}
          onRefresh={onRefresh}
        />,
      );
    });
    expect(
      renderer.root.findAll(n => n.props?.testID === 'agent-map-tiles-layer')
        .length,
    ).toBe(0);
    expect(
      renderer.root.findAll(
        n => n.props?.testID === 'agent-map-pin-KWK-AGNT-03',
      ).length,
    ).toBeGreaterThan(0);

    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });
  });

  it('shows partial-service agents alongside full-service agents with Partial services available tag and scoped pricing', async () => {
    const twoSelectedServices = [
      {
        categoryId: 'cat-elec',
        categoryName: 'Electrician',
        subCategory: {
          id: 'sub-elec-01',
          code: 'ELEC-SUB-01',
          name: 'Fan Installation / Removal',
          price: 149,
        },
      },
      {
        categoryId: 'cat-elec',
        categoryName: 'Electrician',
        subCategory: {
          id: 'sub-elec-02',
          code: 'ELEC-SUB-02',
          name: 'Switch / Socket Repair',
          price: 199,
        },
      },
    ];

    const dbAgents: AgentRecord[] = [
      {
        _id: 'a-full-1',
        agentId: 'KWK-FULL-01',
        fullName: 'Full Pro One',
        status: 'Active',
        availability: true,
        rating: 4.8,
        livelocation: { lat: 28.615, long: 77.425 },
        selectedCategories: [
          {
            categoryId: 'cat-elec',
            categoryName: 'Electrician',
            subCategories: [
              { subCategoryId: 'sub-elec-01', name: 'Fan Installation / Removal', price: 149, selected: true },
              { subCategoryId: 'sub-elec-02', name: 'Switch / Socket Repair', price: 199, selected: true },
            ],
          },
        ],
      },
      {
        _id: 'a-full-2',
        agentId: 'KWK-FULL-02',
        fullName: 'Full Pro Two',
        status: 'Active',
        availability: true,
        rating: 4.9,
        livelocation: { lat: 28.616, long: 77.426 },
        selectedCategories: [
          {
            categoryId: 'cat-elec',
            categoryName: 'Electrician',
            subCategories: [
              { subCategoryId: 'sub-elec-01', name: 'Fan Installation / Removal', price: 149, selected: true },
              { subCategoryId: 'sub-elec-02', name: 'Switch / Socket Repair', price: 199, selected: true },
            ],
          },
        ],
      },
      {
        _id: 'a-partial-1',
        agentId: 'KWK-PARTIAL-01',
        fullName: 'Partial Pro Only',
        status: 'Active',
        availability: true,
        rating: 4.7,
        livelocation: { lat: 28.614, long: 77.424 }, // closer distance, still sorted after full-match agents
        selectedCategories: [
          {
            categoryId: 'cat-elec',
            categoryName: 'Electrician',
            subCategories: [
              { subCategoryId: 'sub-elec-01', name: 'Fan Installation / Removal', price: 149, selected: true },
            ],
          },
        ],
      },
      {
        _id: 'a-none',
        agentId: 'KWK-NONE-01',
        fullName: 'Unrelated Plumber',
        status: 'Active',
        availability: true,
        selectedCategories: [
          {
            categoryId: 'cat-plumb',
            categoryName: 'Plumber',
            subCategories: [
              { subCategoryId: 'sub-plumb-01', name: 'Tap Repair', price: 129, selected: true },
            ],
          },
        ],
      },
    ];

    expect(getAgentServiceMatch(dbAgents[0], twoSelectedServices).isFullMatch).toBe(true);
    expect(getAgentServiceMatch(dbAgents[2], twoSelectedServices).isPartialMatch).toBe(true);
    expect(getAgentServiceMatch(dbAgents[3], twoSelectedServices).matchesAny).toBe(false);

    globalThis.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        count: dbAgents.length,
        data: dbAgents,
      }),
    })) as unknown as typeof fetch;

    const onSelectAgent = jest.fn();
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <AgentSelectionTab
          customer={{
            consumerID: 'KWK-CONS-1',
            location: { lat: 28.6139, long: 77.4235, address: 'Sec 16B' },
          }}
          selectedItems={twoSelectedServices}
          onChangeServices={jest.fn()}
          onSelectAgent={onSelectAgent}
        />,
      );
      await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
    });

    // All 3 matching agents appear; unrelated plumber does not
    const renderedCards = renderer.root.findAll(
      n =>
        typeof n.type === 'string' &&
        typeof n.props?.testID === 'string' &&
        n.props.testID.startsWith('agent-card-'),
    );
    expect(renderedCards.map(c => c.props.testID)).toEqual([
      'agent-card-KWK-FULL-01',
      'agent-card-KWK-FULL-02',
      'agent-card-KWK-PARTIAL-01',
    ]);

    // Only the partial agent shows the Partial services available badge & 1/2 price
    expect(
      renderer.root.findAll(
        n => n.props?.testID === 'agent-partial-badge-KWK-PARTIAL-01',
      ).length,
    ).toBeGreaterThan(0);
    expect(
      renderer.root.findAll(
        n => n.props?.testID === 'agent-partial-badge-KWK-FULL-01',
      ).length,
    ).toBe(0);

    const allTexts = renderer.root
      .findAllByType(Text)
      .map(n => n.props.children)
      .flat()
      .join(' ');
    expect(allTexts).toContain('Partial services available');
    expect(allTexts).toContain('Covers:');
    expect(allTexts).toContain('1 of 2 services');
    expect(allTexts.replace(/₹\s+/g, '₹')).toContain('₹149');
    expect(allTexts.replace(/₹\s+/g, '₹')).toContain('₹348');

    // Selecting the partial agent passes only his matched service item
    const partialSelectBtn = renderer.root.find(
      n => n.props?.testID === 'select-agent-btn-KWK-PARTIAL-01',
    );
    await ReactTestRenderer.act(async () => {
      partialSelectBtn.props.onPress();
    });
    expect(onSelectAgent).toHaveBeenCalledWith(
      expect.objectContaining({ _id: 'a-partial-1' }),
      149,
      [twoSelectedServices[0]],
    );

    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });
  });

  it('unlocks Cancel Request CTA after 1 minute when agent has not accepted and supports Request Again', async () => {
    jest.useFakeTimers();
    let orderCounter = 0;

    const fetchMock = jest.fn(async (url: string, options?: RequestInit) => {
      const urlStr = String(url);
      const method = (options?.method || 'GET').toUpperCase();

      if (urlStr.endsWith('/api/orders') && method === 'POST') {
        orderCounter += 1;
        return {
          ok: true,
          status: 201,
          json: async () => ({
            success: true,
            data: {
              _id: `ord-mongo-${orderCounter}`,
              orderId: `KWK-ORD-2026-8800${orderCounter}`,
              agentId: 'KWK-AGNT-8800313434',
              agentName: 'Swapnil Srivastava',
              taskTitle: 'Fan Installation / Removal',
              totalPrice: 149,
              paymentStatus: 'Pending',
              status: 'Pending',
            },
          }),
        };
      }

      if (urlStr.includes('/api/orders/') && method === 'GET') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: {
              _id: `ord-mongo-${orderCounter}`,
              orderId: `KWK-ORD-2026-8800${orderCounter}`,
              agentId: 'KWK-AGNT-8800313434',
              agentName: 'Swapnil Srivastava',
              taskTitle: 'Fan Installation / Removal',
              totalPrice: 149,
              paymentStatus: 'Pending',
              status: 'Pending',
            },
          }),
        };
      }

      if (urlStr.includes('/api/orders/') && method === 'PUT') {
        const body = JSON.parse(String(options?.body || '{}'));
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: {
              _id: `ord-mongo-${orderCounter}`,
              orderId: `KWK-ORD-2026-8800${orderCounter}`,
              agentId: 'KWK-AGNT-8800313434',
              agentName: 'Swapnil Srivastava',
              taskTitle: 'Fan Installation / Removal',
              totalPrice: 149,
              paymentStatus: 'Pending',
              status: body.status || 'Canceled',
            },
          }),
        };
      }

      return { ok: true, status: 200, json: async () => ({ success: true }) };
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const activeUser = makeUser({
      displayName: 'Rohit Sharma',
      phoneNumber: '+919876543210',
    });
    const onPhaseChange = jest.fn();

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <OrderProgressTab
          user={activeUser}
          agent={{
            _id: 'agent-1',
            agentId: 'KWK-AGNT-8800313434',
            fullName: 'Swapnil Srivastava',
          }}
          customer={{
            consumerID: 'KWK-CONS-1',
            name: 'Rohit Sharma',
            mobileNumber: '9876543210',
            location: { address: 'Palm Heights, Tower B' },
          }}
          selectedItems={[
            {
              categoryId: 'cat-elec',
              categoryName: 'Electrician',
              subCategory: {
                id: 'sub-elec-01',
                code: 'ELEC-SUB-01',
                name: 'Fan Installation / Removal',
                price: 149,
              },
            },
          ]}
          quantities={{ 'cat-elec::sub-elec-01': 1 }}
          entryNote=""
          totalPayable={149}
          onBackToAgents={jest.fn()}
          onGoOrders={jest.fn()}
          onGoHome={jest.fn()}
          onPhaseChange={onPhaseChange}
        />,
      );
      await Promise.resolve();
    });
    await ReactTestRenderer.act(async () => {
      await Promise.resolve();
    });

    // Initially Cancel Request button shows 60s countdown and is disabled
    const cancelBtnInitial = renderer.root.find(
      n => n.props?.testID === 'order-cancel-request-btn',
    );
    expect(cancelBtnInitial.props.disabled).toBe(true);
    const initialBtnText = cancelBtnInitial
      .findAllByType(Text)
      .map(t => t.props.children)
      .flat()
      .join('');
    expect(initialBtnText).toBe('Cancel Request (60s)');

    // Advance 30 seconds -> countdown updates to 30s and remains disabled
    for (let s = 0; s < 30; s += 1) {
      await ReactTestRenderer.act(async () => {
        jest.advanceTimersByTime(1000);
        await Promise.resolve();
      });
    }
    const cancelBtnMid = renderer.root.find(
      n => n.props?.testID === 'order-cancel-request-btn',
    );
    expect(cancelBtnMid.props.disabled).toBe(true);
    expect(
      cancelBtnMid.findAllByType(Text).map(t => t.props.children).flat().join(''),
    ).toBe('Cancel Request (30s)');

    // Advance remaining 30 seconds (1 full minute) -> Cancel Request unlocks
    for (let s = 0; s < 30; s += 1) {
      await ReactTestRenderer.act(async () => {
        jest.advanceTimersByTime(1000);
        await Promise.resolve();
      });
    }
    const cancelBtnReady = renderer.root.find(
      n => n.props?.testID === 'order-cancel-request-btn',
    );
    expect(cancelBtnReady.props.disabled).toBe(false);
    expect(
      cancelBtnReady.findAllByType(Text).map(t => t.props.children).flat().join(''),
    ).toBe('Cancel Request');

    // Tap Cancel Request -> sends PUT /api/orders/:id with status Canceled and shows Request Again
    await ReactTestRenderer.act(async () => {
      await cancelBtnReady.props.onPress();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      'https://kweecko.com/api/orders/ord-mongo-1',
      expect.objectContaining({
        method: 'PUT',
        body: expect.stringContaining('"status":"Canceled"'),
      }),
    );
    expect(onPhaseChange).toHaveBeenCalledWith('request_canceled');

    const requestAgainBtn = renderer.root.find(
      n => n.props?.testID === 'order-request-again-btn',
    );
    expect(
      renderer.root.findAll(
        n => n.props?.testID === 'order-pick-another-agent-btn',
      ).length,
    ).toBeGreaterThan(0);

    // Tap Request Again -> creates a new order request (#2) and resets 60s countdown
    await ReactTestRenderer.act(async () => {
      requestAgainBtn.props.onPress();
      await Promise.resolve();
    });
    await ReactTestRenderer.act(async () => {
      await Promise.resolve();
    });

    expect(orderCounter).toBe(2);
    const cancelBtnReset = renderer.root.find(
      n => n.props?.testID === 'order-cancel-request-btn',
    );
    expect(cancelBtnReset.props.disabled).toBe(true);
    expect(
      cancelBtnReset.findAllByType(Text).map(t => t.props.children).flat().join(''),
    ).toBe('Cancel Request (60s)');

    jest.useRealTimers();
    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });
  });

  it('splits OrdersTab into All Tasks and Canceled tabs', async () => {
    const dbOrders = [
      {
        _id: 'o-1',
        orderId: 'KWK-ORD-101',
        agentId: 'KWK-AGNT-1',
        agentName: 'Swapnil Srivastava',
        taskTitle: 'Fan Installation',
        totalPrice: 149,
        paymentStatus: 'Completed',
        status: 'In Transit',
      },
      {
        _id: 'o-2',
        orderId: 'KWK-ORD-102',
        agentId: 'KWK-AGNT-2',
        agentName: 'Amit Verma',
        taskTitle: 'Switch Repair',
        totalPrice: 199,
        paymentStatus: 'Pending',
        status: 'Canceled',
      },
      {
        _id: 'o-3',
        orderId: 'KWK-ORD-103',
        agentId: 'KWK-AGNT-3',
        agentName: 'Ravi Kumar',
        taskTitle: 'Tap Leak Fix',
        totalPrice: 129,
        paymentStatus: 'Completed',
        status: 'Completed',
      },
      {
        _id: 'o-4',
        orderId: 'KWK-ORD-104',
        agentId: 'KWK-AGNT-4',
        agentName: 'Nitin Sharma',
        taskTitle: 'AC Gas Refill',
        totalPrice: 999,
        paymentStatus: 'Pending',
        status: 'Cancelled',
      },
    ];

    globalThis.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        count: dbOrders.length,
        data: dbOrders,
      }),
    })) as unknown as typeof fetch;

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <OrdersTab
          customerPhone="9876543210"
          selectedItems={[]}
          onBrowseServices={jest.fn()}
        />,
      );
      await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
    });

    // 1st tab ("All Tasks (2)") shows only non-canceled orders
    const activeTabTexts = renderer.root
      .findByProps({ testID: 'orders-tab-active' })
      .findAllByType(Text)
      .map(t => t.props.children)
      .flat()
      .join('');
    const canceledTabTexts = renderer.root
      .findByProps({ testID: 'orders-tab-canceled' })
      .findAllByType(Text)
      .map(t => t.props.children)
      .flat()
      .join('');
    expect(activeTabTexts).toBe('All Tasks (2)');
    expect(canceledTabTexts).toBe('Canceled (2)');

    expect(
      renderer.root.findAll(
        n => n.props?.testID === 'order-history-card-KWK-ORD-101',
      ).length,
    ).toBeGreaterThan(0);
    expect(
      renderer.root.findAll(
        n => n.props?.testID === 'order-history-card-KWK-ORD-103',
      ).length,
    ).toBeGreaterThan(0);
    expect(
      renderer.root.findAll(
        n => n.props?.testID === 'order-history-card-KWK-ORD-102',
      ).length,
    ).toBe(0);
    expect(
      renderer.root.findAll(
        n => n.props?.testID === 'order-history-card-KWK-ORD-104',
      ).length,
    ).toBe(0);

    // Switch to 2nd tab ("Canceled") -> shows only canceled/cancelled orders
    const canceledTabBtn = renderer.root.find(
      n => n.props?.testID === 'orders-tab-canceled',
    );
    await ReactTestRenderer.act(async () => {
      canceledTabBtn.props.onPress();
    });

    expect(
      renderer.root.findAll(
        n => n.props?.testID === 'order-history-card-KWK-ORD-102',
      ).length,
    ).toBeGreaterThan(0);
    expect(
      renderer.root.findAll(
        n => n.props?.testID === 'order-history-card-KWK-ORD-104',
      ).length,
    ).toBeGreaterThan(0);
    expect(
      renderer.root.findAll(
        n => n.props?.testID === 'order-history-card-KWK-ORD-101',
      ).length,
    ).toBe(0);
    expect(
      renderer.root.findAll(
        n => n.props?.testID === 'order-history-card-KWK-ORD-103',
      ).length,
    ).toBe(0);

    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });
  });

  it('renders redesigned SettingsTab with real DB resident profile, address switching/adding, alt mobile edit, and logout', async () => {
    const updatedPayloads: Array<Record<string, unknown>> = [];
    globalThis.fetch = jest.fn(async (url: string, options?: RequestInit) => {
      if (String(url).includes('/api/consumers/updateCustomerData')) {
        const body = JSON.parse(String(options?.body || '{}'));
        updatedPayloads.push(body);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: {
              _id: 'cust-1',
              consumerID: 'KWK-CONS-2026-5',
              name: body.name,
              email: body.email,
              mobileNumber: body.mobileNumber,
              alternateMobile: body.alternateMobile,
              customerStatus: 'Active',
              location: body.location,
              savedAddresses: body.savedAddresses,
            },
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ success: true }) };
    }) as unknown as typeof fetch;

    const alertSpy = jest
      .spyOn(Alert, 'alert')
      .mockImplementation((_title, _msg, buttons) => {
        const logoutBtn = buttons?.find(b => b.text === 'Logout');
        logoutBtn?.onPress?.();
      });

    const onCustomerUpdated = jest.fn();
    const activeUser = makeUser({
      displayName: 'Aman Agarwal',
      email: 'aman@example.com',
      phoneNumber: '+919876543210',
    });

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <SettingsTab
          user={activeUser}
          customer={{
            _id: 'cust-1',
            consumerID: 'KWK-CONS-2026-5',
            name: 'Aman Agarwal',
            email: 'aman@example.com',
            mobileNumber: '9876543210',
            alternateMobile: '9123456789',
            customerStatus: 'Active',
            location: { address: 'Palm Heights, Tower B - 804' },
            savedAddresses: [
              {
                _id: 'addr-1',
                label: 'Tower B, Flat 804',
                address: 'Palm Heights, Sector 62, Gurugram',
                isDefault: true,
              },
              {
                _id: 'addr-2',
                label: 'Villa 14, Silver Springs',
                address: 'Sector 50, Gurugram',
                isDefault: false,
              },
            ],
          }}
          displayName="Aman Agarwal"
          onRefreshCustomer={jest.fn(async () => {})}
          onCustomerUpdated={onCustomerUpdated}
        />,
      );
      await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
    });

    const settingsTexts = renderer.root
      .findAllByType(Text)
      .map(n => n.props.children)
      .flat()
      .join(' ');
    expect(settingsTexts).toContain('Aman Agarwal');
    expect(settingsTexts).toContain('aman@example.com');
    expect(settingsTexts).toContain('+91 98765 43210');
    expect(settingsTexts).toContain('+91 91234 56789');
    expect(settingsTexts).toContain('VERIFIED OWNERSHIP');
    expect(settingsTexts).toContain('Tower B, Flat 804');
    expect(settingsTexts).toContain('Villa 14, Silver Springs');
    expect(settingsTexts).toContain('Logout from Kweecko');

    // Edit CTA and Add Address CTA use primary gradient background
    const editAltBtn = renderer.root.find(
      n => n.props?.testID === 'settings-edit-alt-mobile-btn',
    );
    expect(editAltBtn.props.style?.backgroundImage).toContain('linear-gradient');
    const addAddrBtn = renderer.root.find(
      n => n.props?.testID === 'settings-add-address-btn',
    );
    expect(addAddrBtn.props.style?.backgroundImage).toContain('linear-gradient');

    // Edit alternate mobile number: verifies maxLength=10 and digit-only clamping
    await ReactTestRenderer.act(async () => {
      editAltBtn.props.onPress();
    });
    const altInput = renderer.root.find(
      n => n.props?.testID === 'settings-alt-mobile-input',
    );
    expect(altInput.props.maxLength).toBe(10);
    await ReactTestRenderer.act(async () => {
      altInput.props.onChangeText('99887abc7665511');
    });
    expect(
      renderer.root.find(n => n.props?.testID === 'settings-alt-mobile-input')
        .props.value,
    ).toBe('9988776655');

    await ReactTestRenderer.act(async () => {
      await renderer.root
        .find(n => n.props?.testID === 'settings-save-alt-mobile-btn')
        .props.onPress();
    });
    expect(updatedPayloads[0].alternateMobile).toBe('9988776655');
    expect(onCustomerUpdated).toHaveBeenCalled();

    // Switch default address to Villa 14
    await ReactTestRenderer.act(async () => {
      await renderer.root
        .find(n => n.props?.testID === 'settings-switch-address-1')
        .props.onPress();
    });
    expect(
      (updatedPayloads[1].location as { address?: string })?.address,
    ).toBe('Sector 50, Gurugram');

    // Verify Gate Pass Alerts and Payment Methods rows are removed
    expect(
      renderer.root.findAll(n => n.props?.testID === 'settings-gatepass-toggle')
        .length,
    ).toBe(0);
    expect(
      renderer.root.findAll(n => n.props?.testID === 'settings-payments-row')
        .length,
    ).toBe(0);

    // Logout from Kweecko confirms & triggers signOutUser
    mockSignOutUser.mockClear();
    await ReactTestRenderer.act(async () => {
      renderer.root
        .find(n => n.props?.testID === 'settings-sign-out-btn')
        .props.onPress();
    });
    expect(alertSpy).toHaveBeenCalled();
    expect(mockSignOutUser).toHaveBeenCalledTimes(1);

    alertSpy.mockRestore();
    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });
  });

  it('requires complete address, Name, 10-digit Phone and supports Pin Address on Map with /api/location/geocode', async () => {
    const geocodeCalls: string[] = [];
    globalThis.fetch = jest.fn(async (url: string) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/location/geocode')) {
        geocodeCalls.push(urlStr);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: {
              address: 'Distant Sector 150, Noida, Uttar Pradesh, 201310',
            },
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ success: true }) };
    }) as unknown as typeof fetch;

    const onSave = jest.fn(async () => {});
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <AddressFormModal
          visible={true}
          defaultContactName=""
          defaultContactPhone=""
          initialLat={28.6139}
          initialLong={77.209}
          onClose={jest.fn()}
          onSave={onSave}
        />,
      );
      await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
    });

    // Submitting without Name/Phone/Address is blocked
    await ReactTestRenderer.act(async () => {
      await renderer.root
        .find(n => n.props?.testID === 'address-save-btn')
        .props.onPress();
    });
    expect(onSave).not.toHaveBeenCalled();

    // Enter attending contact person Name and 10-digit Phone (caps at 10 digits)
    await ReactTestRenderer.act(async () => {
      renderer.root
        .find(n => n.props?.testID === 'address-contact-name-input')
        .props.onChangeText('Priya Mehta');
      renderer.root
        .find(n => n.props?.testID === 'address-contact-phone-input')
        .props.onChangeText('981122334499');
      renderer.root
        .find(n => n.props?.testID === 'address-label-input')
        .props.onChangeText('Parents Flat');
    });
    expect(
      renderer.root.find(n => n.props?.testID === 'address-contact-phone-input')
        .props.value,
    ).toBe('9811223344');

    // Tap "Pin Address on Map" link -> opens MapPinPickerModal and queries /api/location/geocode
    await ReactTestRenderer.act(async () => {
      renderer.root
        .find(n => n.props?.testID === 'address-open-map-pin-btn')
        .props.onPress();
      await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
    });
    expect(geocodeCalls.length).toBeGreaterThan(0);

    // Simulate dragging/panning map to a distant area -> triggers /api/location/geocode again
    const dragSurface = renderer.root.find(
      n => n.props?.testID === 'map-pin-drag-surface',
    );
    await ReactTestRenderer.act(async () => {
      dragSurface.props.onResponderGrant?.({
        nativeEvent: { locationX: 160, locationY: 135, touches: [] },
        touchHistory: {
          touchBank: [
            {
              touchActive: true,
              startPageX: 160,
              startPageY: 135,
              currentPageX: 160,
              currentPageY: 135,
              previousPageX: 160,
              previousPageY: 135,
              startTimeStamp: 1,
              currentTimeStamp: 1,
              previousTimeStamp: 1,
            },
          ],
          numberActiveTouches: 1,
          indexOfSingleActiveTouch: 0,
          mostRecentTimeStamp: 1,
        },
      });
      dragSurface.props.onResponderMove?.({
        nativeEvent: { locationX: 240, locationY: 95, touches: [] },
        touchHistory: {
          touchBank: [
            {
              touchActive: true,
              startPageX: 160,
              startPageY: 135,
              currentPageX: 240,
              currentPageY: 95,
              previousPageX: 160,
              previousPageY: 135,
              startTimeStamp: 1,
              currentTimeStamp: 2,
              previousTimeStamp: 1,
            },
          ],
          numberActiveTouches: 1,
          indexOfSingleActiveTouch: 0,
          mostRecentTimeStamp: 2,
        },
      });
      dragSurface.props.onResponderRelease?.({
        nativeEvent: { locationX: 240, locationY: 95, touches: [] },
        touchHistory: {
          touchBank: [
            {
              touchActive: false,
              startPageX: 160,
              startPageY: 135,
              currentPageX: 240,
              currentPageY: 95,
              previousPageX: 240,
              previousPageY: 95,
              startTimeStamp: 1,
              currentTimeStamp: 3,
              previousTimeStamp: 2,
            },
          ],
          numberActiveTouches: 0,
          indexOfSingleActiveTouch: 0,
          mostRecentTimeStamp: 3,
        },
      });
      await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
    });

    const previewTexts = renderer.root
      .findByProps({ testID: 'map-pin-preview-card' })
      .findAllByType(Text)
      .map(t => t.props.children)
      .flat()
      .join(' ');
    expect(previewTexts).toContain(
      'Distant Sector 150, Noida, Uttar Pradesh, 201310',
    );

    // Confirm pinned location -> populates complete address & pinned lat/long
    await ReactTestRenderer.act(async () => {
      renderer.root
        .find(n => n.props?.testID === 'map-pin-confirm-btn')
        .props.onPress();
    });

    expect(
      renderer.root.find(n => n.props?.testID === 'address-complete-input')
        .props.value,
    ).toBe('Distant Sector 150, Noida, Uttar Pradesh, 201310');

    // Save address -> passes Name, Phone, Complete Address, and Lat/Long
    await ReactTestRenderer.act(async () => {
      await renderer.root
        .find(n => n.props?.testID === 'address-save-btn')
        .props.onPress();
    });

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        label: 'Parents Flat',
        contactName: 'Priya Mehta',
        contactPhone: '9811223344',
        address: 'Distant Sector 150, Noida, Uttar Pradesh, 201310',
        lat: expect.any(Number),
        long: expect.any(Number),
      }),
    );

    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });
  });

  it('shows cached OrdersTab data on tab switch without refreshing before 30s, then calls API after 30s and updates only on change', async () => {
    let nowMs = 1_700_000_000_000;
    const dateNowSpy = jest.spyOn(Date, 'now').mockImplementation(() => nowMs);

    let apiOrders = [
      {
        _id: 'ord-cache-1',
        orderId: 'KWK-ORD-C1',
        agentId: 'KWK-AGNT-1',
        agentName: 'Swapnil Srivastava',
        taskTitle: 'Fan Repair',
        totalPrice: 149,
        paymentStatus: 'Completed',
        status: 'In Transit',
      },
    ];

    const fetchMock = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        count: apiOrders.length,
        data: apiOrders,
      }),
    }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    // 1. First visit -> fetches from API and caches
    let r1!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      r1 = ReactTestRenderer.create(
        <OrdersTab
          customerPhone="9876543210"
          selectedItems={[]}
          onBrowseServices={jest.fn()}
        />,
      );
      await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(
      r1.root.findAll(n => n.props?.testID === 'order-history-card-KWK-ORD-C1')
        .length,
    ).toBeGreaterThan(0);
    await ReactTestRenderer.act(async () => {
      r1.unmount();
    });

    // 2. Switch back at +10s (< 30s) -> uses cache and does NOT call API
    nowMs += 10_000;
    fetchMock.mockClear();

    let r2!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      r2 = ReactTestRenderer.create(
        <OrdersTab
          customerPhone="9876543210"
          selectedItems={[]}
          onBrowseServices={jest.fn()}
        />,
      );
      await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(
      r2.root.findAll(n => n.props?.testID === 'order-history-card-KWK-ORD-C1')
        .length,
    ).toBeGreaterThan(0);
    await ReactTestRenderer.act(async () => {
      r2.unmount();
    });

    // 3. Switch back at +31s (> 30s) with changed API data -> calls API and updates UI
    nowMs += 25_000; // total +35s since initial fetch
    apiOrders = [
      ...apiOrders,
      {
        _id: 'ord-cache-2',
        orderId: 'KWK-ORD-C2',
        agentId: 'KWK-AGNT-2',
        agentName: 'Amit Verma',
        taskTitle: 'AC Inspection',
        totalPrice: 299,
        paymentStatus: 'Completed',
        status: 'Accepted',
      },
    ];

    let r3!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      r3 = ReactTestRenderer.create(
        <OrdersTab
          customerPhone="9876543210"
          selectedItems={[]}
          onBrowseServices={jest.fn()}
        />,
      );
      await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(
      r3.root.findAll(n => n.props?.testID === 'order-history-card-KWK-ORD-C2')
        .length,
    ).toBeGreaterThan(0);

    dateNowSpy.mockRestore();
    await ReactTestRenderer.act(async () => {
      r3.unmount();
    });
  });
});

describe('Private Drive in-place upload script', () => {
  it('mints RSA JWT and PATCHes an existing private Drive file ID in-place', () => {
    const { execFileSync } = require('child_process');
    const path = require('path');
    const { pathToFileURL } = require('url');
    const nodeProcess = (
      globalThis as unknown as {
        process: { execPath: string; cwd: () => string };
      }
    ).process;
    const scriptUrl = pathToFileURL(
      path.resolve(nodeProcess.cwd(), 'scripts/upload-to-drive-inplace.mjs'),
    ).href;

    const inlineTest = `
      import crypto from 'node:crypto';
      import assert from 'node:assert/strict';
      const mod = await import(${JSON.stringify(scriptUrl)});
      const { privateKey } = crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048,
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
        publicKeyEncoding: { type: 'spki', format: 'pem' },
      });
      const saJson = JSON.stringify({
        client_email: 'ci-bot@example.iam.gserviceaccount.com',
        private_key: privateKey,
      });
      const calls = [];
      const mockFetch = async (url, init) => {
        calls.push({ url, method: init.method, headers: init.headers, body: init.body });
        if (String(url).includes('oauth2.googleapis.com/token')) {
          return {
            ok: true,
            status: 200,
            text: async () => JSON.stringify({ access_token: 'mock-access-token' }),
          };
        }
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ id: 'FIXED_PRIVATE_FILE_ID', name: 'ConsumerApp-Android.apk' }),
        };
      };
      const result = await mod.uploadDriveFileInPlace({
        fileId: 'FIXED_PRIVATE_FILE_ID',
        filePath: 'dist/ConsumerApp-Android.apk',
        mimeType: 'application/vnd.android.package-archive',
        serviceAccountJson: Buffer.from(saJson, 'utf8').toString('base64'),
        fetchImpl: mockFetch,
        readFileSyncImpl: () => Buffer.from('apk-binary-payload'),
      });
      assert.equal(calls.length, 2);
      assert.equal(calls[1].method, 'PATCH');
      assert.equal(
        calls[1].url,
        'https://www.googleapis.com/upload/drive/v3/files/FIXED_PRIVATE_FILE_ID?uploadType=media&supportsAllDrives=true',
      );
      assert.equal(calls[1].headers.Authorization, 'Bearer mock-access-token');
      assert.equal(result.viewUrl, 'https://drive.google.com/file/d/FIXED_PRIVATE_FILE_ID/view');
      console.log('DRIVE_INPLACE_OK');
    `;

    const stdout = execFileSync(
      nodeProcess.execPath,
      ['--input-type=module', '--eval', inlineTest],
      { encoding: 'utf8' },
    );
    expect(stdout).toContain('DRIVE_INPLACE_OK');
  });
});

describe('Settings address delete, max capacity & auto-GPS reverse geocode', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.clearAllMocks();
  });

  it('shows red Delete Address icon near Switch CTA, deletes saved address, and hides Add CTA at max capacity', async () => {
    const updatedPayloads: Array<Record<string, unknown>> = [];
    globalThis.fetch = jest.fn(async (_url: string, options?: RequestInit) => {
      const body = JSON.parse(String(options?.body || '{}'));
      updatedPayloads.push(body);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: {
            _id: 'cust-1',
            name: body.name,
            email: body.email,
            mobileNumber: body.mobileNumber,
            location: body.location,
            savedAddresses: body.savedAddresses,
          },
        }),
      };
    }) as unknown as typeof fetch;

    const alertSpy = jest
      .spyOn(Alert, 'alert')
      .mockImplementation((_title, _msg, buttons) => {
        const delBtn = buttons?.find(b => b.text === 'Delete');
        delBtn?.onPress?.();
      });

    const onCustomerUpdated = jest.fn();
    const activeUser = makeUser({
      displayName: 'Aman Agarwal',
      email: 'aman@example.com',
      phoneNumber: '+919876543210',
    });

    const maxAddresses = Array.from({ length: MAX_SAVED_ADDRESSES }, (_, i) => ({
      _id: `addr-${i + 1}`,
      label: `Flat ${i + 1}`,
      address: `Tower ${i + 1}, Palm Heights, Gurugram`,
      isDefault: i === 0,
    }));

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <SettingsTab
          user={activeUser}
          customer={{
            _id: 'cust-1',
            name: 'Aman Agarwal',
            email: 'aman@example.com',
            mobileNumber: '9876543210',
            location: { address: maxAddresses[0].address },
            savedAddresses: maxAddresses,
          }}
          displayName="Aman Agarwal"
          onRefreshCustomer={jest.fn(async () => {})}
          onCustomerUpdated={onCustomerUpdated}
        />,
      );
      await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
    });

    // At MAX_SAVED_ADDRESSES, Add Address CTA must be removed
    expect(
      renderer.root.findAll(n => n.props?.testID === 'settings-add-address-btn')
        .length,
    ).toBe(0);

    // Delete button appears near Switch CTA on secondary item
    const deleteBtn = renderer.root.find(
      n => n.props?.testID === 'settings-delete-address-1',
    );
    await ReactTestRenderer.act(async () => {
      await deleteBtn.props.onPress();
      await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
    });

    expect(alertSpy).toHaveBeenCalled();
    expect(updatedPayloads[0].savedAddresses).toHaveLength(
      MAX_SAVED_ADDRESSES - 1,
    );
    expect(onCustomerUpdated).toHaveBeenCalled();

    alertSpy.mockRestore();
    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });
  });

  it('auto-fetches GPS coordinates & address when AddressFormModal opens without initial coords and supports Nominatim fallback', async () => {
    const fetchMock = jest.fn(async (url: string) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/location/geocode')) {
        return {
          ok: false,
          status: 500,
          json: async () => ({ success: false }),
        };
      }
      if (urlStr.includes('nominatim.openstreetmap.org/reverse')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            display_name: 'DLF Phase 5, Sector 53, Gurugram, Haryana, 122002',
            address: {
              road: 'Golf Course Road',
              city: 'Gurugram',
              state: 'Haryana',
              postcode: '122002',
            },
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ success: true }) };
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const geoDirect = await reverseGeocode(28.4421, 77.0932);
    expect(geoDirect?.address).toContain('DLF Phase 5');

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <AddressFormModal
          visible={true}
          defaultContactName="Aman"
          defaultContactPhone="9876543210"
          initialLat={null}
          initialLong={null}
          onClose={jest.fn()}
          onSave={jest.fn()}
        />,
      );
      await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
    });

    const coordsText = renderer.root
      .find(n => n.props?.testID === 'address-pinned-coords')
      .findAllByType(Text)
      .map(t => t.props.children)
      .flat()
      .join(' ');
    expect(coordsText).toContain('28.442100, 77.093200');
    expect(
      renderer.root.find(n => n.props?.testID === 'address-complete-input').props
        .value,
    ).toContain('DLF Phase 5');

    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });
  });

  it('locationService accepts Android coarse permission and falls back to low-accuracy GPS on timeout', async () => {
    const { PermissionsAndroid } = require('react-native');
    const origReqMultiple = PermissionsAndroid.requestMultiple;
    PermissionsAndroid.requestMultiple = jest.fn(async () => ({
      [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION]:
        PermissionsAndroid.RESULTS.DENIED,
      [PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION]:
        PermissionsAndroid.RESULTS.GRANTED,
    }));

    let attempt = 0;
    const mockGeo = {
      setRNConfiguration: jest.fn(),
      requestAuthorization: jest.fn((ok?: () => void) => ok?.()),
      getCurrentPosition: jest.fn(
        (
          onSuccess: (pos: {
            coords: { latitude: number; longitude: number };
          }) => void,
          onError: (err: { code: number; message: string }) => void,
        ) => {
          attempt += 1;
          if (attempt === 1) {
            onError({ code: 3, message: 'Location request timed out' });
          } else {
            onSuccess({ coords: { latitude: 28.5355, longitude: 77.391 } });
          }
        },
      ),
    };

    try {
      await jest.isolateModulesAsync(async () => {
        jest.doMock('@react-native-community/geolocation', () => mockGeo);
        const realLoc = jest.requireActual('../src/services/locationService');
        const coords = await realLoc.getCurrentLocation();
        expect(coords).toEqual({ latitude: 28.5355, longitude: 77.391 });
        expect(attempt).toBe(2);
      });
    } finally {
      PermissionsAndroid.requestMultiple = origReqMultiple;
    }
  });
});
