import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CustomerRecord, ServiceCategory } from './consumerApi';

const CATEGORIES_CACHE_KEY = 'kweecko:home-categories-v1';
const customerCacheKey = (uid: string) => `kweecko:home-customer-v1:${uid}`;

let memoryCategoriesCache: ServiceCategory[] | null = null;
const memoryCustomerCache = new Map<string, CustomerRecord>();

/** Checks whether two JSON-serializable API payloads have identical content. */
export function hasApiDataChanged<T>(previous: T, next: T): boolean {
  try {
    return JSON.stringify(previous) !== JSON.stringify(next);
  } catch {
    return true;
  }
}

/** Synchronously returns cached categories if already loaded in memory. */
export function getMemoryCachedCategories(): ServiceCategory[] | null {
  return memoryCategoriesCache;
}

/** Synchronously returns cached customer record in memory for the given UID. */
export function getMemoryCachedCustomer(uid: string): CustomerRecord | null {
  return memoryCustomerCache.get(uid) ?? null;
}

/** Loads cached Home categories from memory or persistent AsyncStorage. */
export async function loadCachedHomeCategories(): Promise<
  ServiceCategory[] | null
> {
  if (memoryCategoriesCache && memoryCategoriesCache.length > 0) {
    return memoryCategoriesCache;
  }
  try {
    const raw = await AsyncStorage.getItem(CATEGORIES_CACHE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      memoryCategoriesCache = parsed as ServiceCategory[];
      return memoryCategoriesCache;
    }
  } catch {
    // Ignore corrupt or unavailable cache and let fresh API load.
  }
  return null;
}

/** Saves Home categories to both in-memory and AsyncStorage caches. */
export async function saveCachedHomeCategories(
  categories: ServiceCategory[],
): Promise<void> {
  memoryCategoriesCache = categories;
  try {
    await AsyncStorage.setItem(
      CATEGORIES_CACHE_KEY,
      JSON.stringify(categories),
    );
  } catch {
    // Non-fatal if storage write fails.
  }
}

/** Loads cached customer record from memory or persistent AsyncStorage. */
export async function loadCachedHomeCustomer(
  uid: string,
): Promise<CustomerRecord | null> {
  const mem = memoryCustomerCache.get(uid);
  if (mem) {
    return mem;
  }
  try {
    const raw = await AsyncStorage.getItem(customerCacheKey(uid));
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as CustomerRecord | null;
    if (parsed && typeof parsed === 'object') {
      memoryCustomerCache.set(uid, parsed);
      return parsed;
    }
  } catch {
    // Ignore corrupt or unavailable cache.
  }
  return null;
}

/** Saves customer record to both in-memory and AsyncStorage caches. */
export async function saveCachedHomeCustomer(
  uid: string,
  customer: CustomerRecord,
): Promise<void> {
  memoryCustomerCache.set(uid, customer);
  try {
    await AsyncStorage.setItem(customerCacheKey(uid), JSON.stringify(customer));
  } catch {
    // Non-fatal if storage write fails.
  }
}

/** Clears in-memory Home caches (used on sign-out or tests). */
export function clearHomeMemoryCache(): void {
  memoryCategoriesCache = null;
  memoryCustomerCache.clear();
}
