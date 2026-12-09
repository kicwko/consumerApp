/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';

// App.tsx wires up Firebase Auth / Google Sign-In, which need a real native
// bridge that doesn't exist in the Jest environment. Mock the service layer
// so this stays a plain smoke test of the component tree.
jest.mock('../src/services/firebaseAuth', () => ({
  subscribeToAuthState: (callback: (user: null) => void) => {
    callback(null);
    return () => {};
  },
}));
jest.mock('../src/services/googleAuth', () => ({
  configureGoogleSignIn: () => {},
}));
// ProfileFormScreen pulls in @react-native-community/geolocation transitively
// via locationService, which also needs a real native bridge.
jest.mock('../src/services/locationService', () => ({
  getCurrentLocation: async () => ({ latitude: 0, longitude: 0 }),
  formatCoordinates: () => '',
}));
jest.mock('react-native-image-picker', () => ({
  launchCamera: async () => ({ didCancel: true }),
}));
// profileService pulls in @react-native-async-storage/async-storage, which
// ships an ES module build Jest can't parse without extra config.
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async () => null,
  setItem: async () => {},
  removeItem: async () => {},
}));
jest.mock('../src/services/profileService', () => ({
  isProfileComplete: async () => false,
  saveProfile: async () => {},
  getProfile: async () => null,
}));

test('renders correctly', async () => {
  await ReactTestRenderer.act(() => {
    ReactTestRenderer.create(<App />);
  });
});
