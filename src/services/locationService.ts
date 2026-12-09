import { PermissionsAndroid, Platform } from 'react-native';
import Geolocation from '@react-native-community/geolocation';

export type Coordinates = {
  latitude: number;
  longitude: number;
};

let geolocationConfigured = false;

function ensureGeolocationConfigured() {
  if (geolocationConfigured) {
    return;
  }
  geolocationConfigured = true;
  const rnGeo = Geolocation as unknown as {
    setRNConfiguration?: (config: {
      skipPermissionRequests?: boolean;
      authorizationLevel?: 'always' | 'whenInUse' | 'auto';
      enableBackgroundLocationUpdates?: boolean;
      locationProvider?: 'playServices' | 'android' | 'auto';
    }) => void;
  };
  if (typeof rnGeo.setRNConfiguration === 'function') {
    rnGeo.setRNConfiguration({
      skipPermissionRequests: false,
      authorizationLevel: 'whenInUse',
      enableBackgroundLocationUpdates: false,
      locationProvider: 'auto',
    });
  }
}

/**
 * Requests runtime location permission on Android (accepting Precise or
 * Approximate location) and triggers iOS authorization prompt when supported.
 */
export async function requestLocationPermission(): Promise<boolean> {
  ensureGeolocationConfigured();

  if (Platform.OS === 'ios') {
    const iosGeo = Geolocation as unknown as {
      requestAuthorization?: (
        success?: () => void,
        error?: (err: unknown) => void,
      ) => void;
    };
    if (typeof iosGeo.requestAuthorization === 'function') {
      await new Promise<void>(resolve => {
        let settled = false;
        const finish = () => {
          if (!settled) {
            settled = true;
            resolve();
          }
        };
        try {
          iosGeo.requestAuthorization?.(finish, finish);
          // Resolve promptly if the native method is synchronous/void-only
          setTimeout(finish, 300);
        } catch {
          finish();
        }
      });
    }
    return true;
  }

  if (Platform.OS !== 'android') {
    return true;
  }

  if (typeof PermissionsAndroid.requestMultiple === 'function') {
    const results = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
    ]);
    return (
      results[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION] ===
        PermissionsAndroid.RESULTS.GRANTED ||
      results[PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION] ===
        PermissionsAndroid.RESULTS.GRANTED
    );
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

type PositionError = {
  code?: number;
  message?: string;
};

function getPositionOnce(options: {
  enableHighAccuracy: boolean;
  timeout: number;
  maximumAge: number;
}): Promise<Coordinates> {
  return new Promise((resolve, reject) => {
    Geolocation.getCurrentPosition(
      position => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
      },
      (error: PositionError) => {
        reject(error);
      },
      options,
    );
  });
}

/**
 * Requests permission (if needed) and resolves with the device's current
 * GPS coordinates, automatically falling back to network/cached location when
 * high-accuracy GPS times out indoors.
 */
export async function getCurrentLocation(): Promise<Coordinates> {
  const granted = await requestLocationPermission();
  if (!granted) {
    throw new Error('Location permission was denied. Please enable Location access.');
  }

  try {
    return await getPositionOnce({
      enableHighAccuracy: true,
      timeout: 8000,
      maximumAge: 15000,
    });
  } catch (highAccErr) {
    const errObj = highAccErr as PositionError | null;
    if (errObj?.code === 1) {
      throw new Error(
        errObj.message || 'Location permission was denied in device settings.',
      );
    }

    try {
      return await getPositionOnce({
        enableHighAccuracy: false,
        timeout: 12000,
        maximumAge: 60000,
      });
    } catch (lowAccErr) {
      const lowErrObj = lowAccErr as PositionError | null;
      if (lowErrObj?.code === 1) {
        throw new Error(
          lowErrObj.message ||
            'Location permission was denied in device settings.',
        );
      }

      try {
        return await getPositionOnce({
          enableHighAccuracy: false,
          timeout: 10000,
          maximumAge: Number.MAX_SAFE_INTEGER,
        });
      } catch (finalErr) {
        const finalObj = finalErr as PositionError | null;
        throw new Error(
          finalObj?.message ||
            'Could not determine your location. Please turn on device GPS and try again.',
        );
      }
    }
  }
}

/**
 * Formats coordinates into a short human-readable string.
 */
export function formatCoordinates({ latitude, longitude }: Coordinates): string {
  return `Near ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
}
