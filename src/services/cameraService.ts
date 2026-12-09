import { PermissionsAndroid, Platform } from 'react-native';
import { launchCamera } from 'react-native-image-picker';

export type CapturedSelfie = {
  uri: string;
  dataUrl: string;
};

/** Requests runtime camera permission on Android before launching the camera. */
export async function requestCameraPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }
  const result = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.CAMERA,
    {
      title: 'Camera Permission',
      message:
        'Kweecko uses your camera to capture a resident selfie for verified gate entry.',
      buttonPositive: 'Allow',
      buttonNegative: 'Deny',
    },
  );
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

/**
 * Opens the device front camera to capture a selfie.
 * Returns null if the user cancels the camera screen.
 */
export async function captureSelfie(): Promise<CapturedSelfie | null> {
  const granted = await requestCameraPermission();
  if (!granted) {
    throw new Error('Camera permission was denied.');
  }

  const result = await launchCamera({
    mediaType: 'photo',
    cameraType: 'front',
    includeBase64: true,
    quality: 0.6,
    maxWidth: 600,
    maxHeight: 600,
    saveToPhotos: false,
  });

  if (result.didCancel) {
    return null;
  }

  if (result.errorCode) {
    throw new Error(
      result.errorMessage ||
        (result.errorCode === 'camera_unavailable'
          ? 'Camera is not available on this device.'
          : result.errorCode === 'permission'
            ? 'Camera permission was denied.'
            : 'Could not open camera.'),
    );
  }

  const asset = result.assets?.[0];
  if (!asset?.uri) {
    throw new Error('No photo was captured. Please try again.');
  }

  const mimeType = asset.type || 'image/jpeg';
  const dataUrl = asset.base64
    ? `data:${mimeType};base64,${asset.base64}`
    : asset.uri;

  return {
    uri: asset.uri,
    dataUrl,
  };
}
