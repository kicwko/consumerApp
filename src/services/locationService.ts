import { PermissionsAndroid, Platform } from 'react-native';
import Geolocation from '@react-native-community/geolocation';

export type Coordinates = {
  latitude: number;
  longitude: number;
};

/**
 * Requests runtime location permission on Android. On iOS, permission is
 * requested automatically by the OS when `getCurrentLocation` is called
 * (driven by NSLocationWhenInUseUsageDescription in Info.plist), so this
 * always resolves true there.
 */
export async function requestLocationPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }
  const result = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    {
      title: 'Location Permission',
      message:
        'Kweecko uses your location to auto-fill your address when booking services.',
      buttonPositive: 'Allow',
      buttonNegative: 'Deny',
    },
  );
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

/**
 * Requests permission (if needed) and resolves with the device's current
 * GPS coordinates.
 */
export async function getCurrentLocation(): Promise<Coordinates> {
  const granted = await requestLocationPermission();
  if (!granted) {
    throw new Error('Location permission was denied.');
  }

  return new Promise((resolve, reject) => {
    Geolocation.getCurrentPosition(
      position => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
      },
      error => {
        reject(new Error(error.message || 'Could not determine your location.'));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 },
    );
  });
}

/**
 * Formats coordinates into a short human-readable placeholder string.
 *
 * NOTE: this does not reverse-geocode to a street address — that needs a
 * geocoding API (e.g. Google Maps Geocoding API) and an API key this app
 * doesn't have configured. The user can still edit the address field after
 * detection to add the actual address.
 */
export function formatCoordinates({ latitude, longitude }: Coordinates): string {
  return `Near ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
}
