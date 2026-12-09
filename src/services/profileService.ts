import AsyncStorage from '@react-native-async-storage/async-storage';

export type Gender = 'male' | 'female' | 'other';

export type ProfileData = {
  name: string;
  email?: string;
  mobileNumber?: string;
  dob: string; // DD/MM/YYYY
  gender: Gender;
  societyName?: string;
  streetAddress?: string;
  address: string;
};

const completeKey = (uid: string) => `kweecko:profile-complete:${uid}`;
const dataKey = (uid: string) => `kweecko:profile-data:${uid}`;

/** True if this user has already filled in the one-time profile form. */
export async function isProfileComplete(uid: string): Promise<boolean> {
  const value = await AsyncStorage.getItem(completeKey(uid));
  return value === 'true';
}

/** Persists the profile form answers locally and marks the profile complete. */
export async function saveProfile(uid: string, data: ProfileData): Promise<void> {
  await AsyncStorage.setItem(dataKey(uid), JSON.stringify(data));
  await AsyncStorage.setItem(completeKey(uid), 'true');
}

/** Reads back a previously saved profile, if any. */
export async function getProfile(uid: string): Promise<ProfileData | null> {
  const raw = await AsyncStorage.getItem(dataKey(uid));
  return raw ? (JSON.parse(raw) as ProfileData) : null;
}
