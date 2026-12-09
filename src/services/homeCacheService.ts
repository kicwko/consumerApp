import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  normalizeMobileNumber,
  type CustomerRecord,
  type OrderRecord,
  type ServiceCategory,
} from './consumerApi';

const CATEGORIES_CACHE_KEY = 'kweecko:home-categories-v1';
const customerCacheKey = (uid: string) => `kweecko:home-customer-v1:${uid}`;
const ordersCacheKey = (phone: string) =>
  `kweecko:orders-v1:${normalizeMobileNumber(phone) || phone.trim()}`;

export const CACHE_STALE_MS = 30 * 1000;
export const ORDERS_CACHE_STALE_MS = CACHE_STALE_MS;

export type CategoriesCacheEntry = {
  categories: ServiceCategory[];
  lastFetchedAt: number;
};

export type CustomerCacheEntry = {
  customer: CustomerRecord;
  lastFetchedAt: number;
};

export type OrdersCacheEntry = {
  orders: OrderRecord[];
  lastFetchedAt: number;
};

let memoryCategoriesCache: CategoriesCacheEntry | null = null;
const memoryCustomerCache = new Map<string, CustomerCacheEntry>();
const memoryOrdersCache = new Map<string, OrdersCacheEntry>();

/** Checks whether two JSON-serializable API payloads have identical content. */
export function hasApiDataChanged<T>(previous: T, next: T): boolean {
  try {
    return JSON.stringify(previous) !== JSON.stringify(next);
  } catch {
    return true;
  }
}

/** Returns true if cached data is missing a timestamp or older than 30 seconds. */
export function isCacheStale(
  lastFetchedAt: number | null | undefined,
  now: number = Date.now(),
): boolean {
  if (typeof lastFetchedAt !== 'number' || !Number.isFinite(lastFetchedAt)) {
    return true;
  }
  return now - lastFetchedAt > CACHE_STALE_MS;
}

export const isOrdersCacheStale = isCacheStale;

/** Synchronously returns cached categories & timestamp if already loaded in memory. */
export function getMemoryCachedCategoriesMeta(): CategoriesCacheEntry | null {
  return memoryCategoriesCache;
}

/** Synchronously returns cached categories if already loaded in memory. */
export function getMemoryCachedCategories(): ServiceCategory[] | null {
  return memoryCategoriesCache?.categories ?? null;
}

/** Synchronously returns cached customer & timestamp in memory for the given UID. */
export function getMemoryCachedCustomerMeta(
  uid: string,
): CustomerCacheEntry | null {
  return memoryCustomerCache.get(uid) ?? null;
}

/** Synchronously returns cached customer record in memory for the given UID. */
export function getMemoryCachedCustomer(uid: string): CustomerRecord | null {
  return memoryCustomerCache.get(uid)?.customer ?? null;
}

/** Loads cached Home categories + timestamp from memory or persistent AsyncStorage. */
export async function loadCachedHomeCategoriesMeta(): Promise<CategoriesCacheEntry | null> {
  if (memoryCategoriesCache && memoryCategoriesCache.categories.length > 0) {
    return memoryCategoriesCache;
  }
  try {
    const raw = await AsyncStorage.getItem(CATEGORIES_CACHE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      const entry: CategoriesCacheEntry = {
        categories: parsed as ServiceCategory[],
        lastFetchedAt: 0,
      };
      memoryCategoriesCache = entry;
      return entry;
    }
    if (
      parsed &&
      typeof parsed === 'object' &&
      Array.isArray((parsed as Partial<CategoriesCacheEntry>).categories)
    ) {
      const obj = parsed as Partial<CategoriesCacheEntry>;
      const entry: CategoriesCacheEntry = {
        categories: obj.categories!,
        lastFetchedAt:
          typeof obj.lastFetchedAt === 'number' ? obj.lastFetchedAt : 0,
      };
      memoryCategoriesCache = entry;
      return entry;
    }
  } catch {
    // Ignore corrupt or unavailable cache and let fresh API load.
  }
  return null;
}

/** Loads cached Home categories from memory or persistent AsyncStorage. */
export async function loadCachedHomeCategories(): Promise<
  ServiceCategory[] | null
> {
  const entry = await loadCachedHomeCategoriesMeta();
  return entry?.categories ?? null;
}

/** Saves Home categories and timestamp to both in-memory and AsyncStorage caches. */
export async function saveCachedHomeCategories(
  categories: ServiceCategory[],
  lastFetchedAt: number = Date.now(),
): Promise<void> {
  const entry: CategoriesCacheEntry = { categories, lastFetchedAt };
  memoryCategoriesCache = entry;
  try {
    await AsyncStorage.setItem(CATEGORIES_CACHE_KEY, JSON.stringify(entry));
  } catch {
    // Non-fatal if storage write fails.
  }
}

/** Loads cached customer record + timestamp from memory or persistent AsyncStorage. */
export async function loadCachedHomeCustomerMeta(
  uid: string,
): Promise<CustomerCacheEntry | null> {
  const mem = memoryCustomerCache.get(uid);
  if (mem) {
    return mem;
  }
  try {
    const raw = await AsyncStorage.getItem(customerCacheKey(uid));
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object') {
      const maybeMeta = parsed as Partial<CustomerCacheEntry>;
      const entry: CustomerCacheEntry =
        maybeMeta.customer && typeof maybeMeta.customer === 'object'
          ? {
              customer: maybeMeta.customer,
              lastFetchedAt:
                typeof maybeMeta.lastFetchedAt === 'number'
                  ? maybeMeta.lastFetchedAt
                  : 0,
            }
          : {
              customer: parsed as CustomerRecord,
              lastFetchedAt: 0,
            };
      memoryCustomerCache.set(uid, entry);
      return entry;
    }
  } catch {
    // Ignore corrupt or unavailable cache.
  }
  return null;
}

/** Loads cached customer record from memory or persistent AsyncStorage. */
export async function loadCachedHomeCustomer(
  uid: string,
): Promise<CustomerRecord | null> {
  const entry = await loadCachedHomeCustomerMeta(uid);
  return entry?.customer ?? null;
}

/** Saves customer record and timestamp to both in-memory and AsyncStorage caches. */
export async function saveCachedHomeCustomer(
  uid: string,
  customer: CustomerRecord,
  lastFetchedAt: number = Date.now(),
): Promise<void> {
  const entry: CustomerCacheEntry = { customer, lastFetchedAt };
  memoryCustomerCache.set(uid, entry);
  try {
    await AsyncStorage.setItem(customerCacheKey(uid), JSON.stringify(entry));
  } catch {
    // Non-fatal if storage write fails.
  }
}

/** Synchronously returns cached orders and timestamp in memory for the given phone. */
export function getMemoryCachedOrders(
  customerPhone: string,
): OrdersCacheEntry | null {
  const key = normalizeMobileNumber(customerPhone) || customerPhone.trim();
  if (!key) {
    return null;
  }
  return memoryOrdersCache.get(key) ?? null;
}

/** Loads cached orders from memory or persistent AsyncStorage. */
export async function loadCachedOrders(
  customerPhone: string,
): Promise<OrdersCacheEntry | null> {
  const key = normalizeMobileNumber(customerPhone) || customerPhone.trim();
  if (!key) {
    return null;
  }
  const mem = memoryOrdersCache.get(key);
  if (mem) {
    return mem;
  }
  try {
    const raw = await AsyncStorage.getItem(ordersCacheKey(key));
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<OrdersCacheEntry> | null;
    if (
      parsed &&
      Array.isArray(parsed.orders) &&
      typeof parsed.lastFetchedAt === 'number'
    ) {
      const entry: OrdersCacheEntry = {
        orders: parsed.orders,
        lastFetchedAt: parsed.lastFetchedAt,
      };
      memoryOrdersCache.set(key, entry);
      return entry;
    }
  } catch {
    // Ignore corrupt or unavailable cache.
  }
  return null;
}

/** Saves orders list and refresh timestamp to memory and AsyncStorage caches. */
export async function saveCachedOrders(
  customerPhone: string,
  orders: OrderRecord[],
  lastFetchedAt: number = Date.now(),
): Promise<void> {
  const key = normalizeMobileNumber(customerPhone) || customerPhone.trim();
  if (!key) {
    return;
  }
  const entry: OrdersCacheEntry = { orders, lastFetchedAt };
  memoryOrdersCache.set(key, entry);
  try {
    await AsyncStorage.setItem(ordersCacheKey(key), JSON.stringify(entry));
  } catch {
    // Non-fatal if storage write fails.
  }
}

/** Clears in-memory Home & Orders caches (used on sign-out or tests). */
export function clearHomeMemoryCache(): void {
  memoryCategoriesCache = null;
  memoryCustomerCache.clear();
  memoryOrdersCache.clear();
}
