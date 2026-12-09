import type { User } from './firebaseAuth';

export const API_BASE_URL = 'https://kweecko.com';
const REQUEST_TIMEOUT_MS = 15000;
export const MAX_SAVED_ADDRESSES = 5;

export type CustomerStatus = 'Active' | 'Blocked' | 'New' | 'Pending' | string;

export type LoginMethod = 'mobile' | 'google' | 'email';

export type CustomerLocation = {
  address?: string;
  contactName?: string;
  contactPhone?: string;
  lat?: number;
  long?: number;
  latitude?: number;
  longitude?: number;
  flat?: string;
  street?: string;
  landmark?: string;
  city?: string;
  state?: string;
  pincode?: string;
  country?: string;
};

export type CustomerSavedAddress = {
  _id?: string;
  label?: string;
  address?: string;
  contactName?: string;
  contactPhone?: string;
  name?: string;
  phone?: string;
  lat?: number | null;
  long?: number | null;
  flat?: string;
  street?: string;
  landmark?: string;
  city?: string;
  state?: string;
  pincode?: string;
  isDefault?: boolean;
};

export type CustomerRecord = {
  consumerID?: string;
  _id?: string;
  id?: string;
  name?: string;
  email?: string;
  mobileNumber?: string;
  alternateMobile?: string;
  alternateMobileNumber?: string;
  gender?: string;
  dateOfBirth?: string;
  location?: CustomerLocation;
  customerStatus?: CustomerStatus;
  status?: CustomerStatus;
  comment?: string;
  photo?: string;
  avatar?: string;
  isVerified?: boolean;
  savedAddresses?: CustomerSavedAddress[];
};

export type ServiceSubCategory = {
  id: string;
  _id?: string;
  name: string;
  code: string;
  icon?: string;
  description?: string;
  basePrice?: string;
  price?: number;
  sla?: string;
  mode?: 'INSTANT' | 'SCHEDULED' | string;
  pricingTier?: string;
  commission?: string;
  skills?: string[];
  status?: string;
  compliance?: string;
  isActive?: boolean;
  surge?: string;
};

export type ServiceCategory = {
  _id: string;
  name: string;
  code: string;
  icon?: string;
  description?: string;
  skills?: string[];
  fleetCount?: number;
  sla?: string;
  mode?: 'INSTANT' | 'SCHEDULED' | string;
  pricingTier?: string;
  basePrice?: string;
  price?: number;
  commission?: string;
  status?: string;
  compliance?: string;
  isActive?: boolean;
  surge?: string;
  subCategories?: ServiceSubCategory[];
};

export type AgentSelectedSubCategory = {
  _id?: string;
  subCategoryId?: string;
  name?: string;
  price?: number;
  selected?: boolean;
};

export type AgentSelectedCategory = {
  _id?: string;
  categoryId?: string;
  categoryName?: string;
  price?: number;
  subCategories?: AgentSelectedSubCategory[];
};

export type AgentRecord = {
  _id: string;
  agentId?: string;
  applicationId?: string;
  fullName?: string;
  name?: string;
  email?: string;
  phone?: string;
  userType?: string;
  role?: string;
  service?: string;
  professions?: string[];
  selectedCategories?: AgentSelectedCategory[];
  subCategory?: string;
  subCategories?: string[];
  expYears?: string;
  visitingCharges?: number | null;
  hourlyRate?: number | null;
  cluster?: string;
  rating?: number | null;
  reviews?: number | null;
  tasks?: number | null;
  verified?: string;
  status?: string;
  availability?: boolean;
  availabilty?: boolean;
  faceVerified?: boolean;
  policeVerification?: {
    status?: string;
  };
  photo?: string;
  avatar?: string;
  selfie?: string;
  location?: {
    latitude?: number | null;
    longitude?: number | null;
    city?: string;
    state?: string;
    address?: string;
  };
  livelocation?: {
    lat?: number | null;
    long?: number | null;
    latitude?: number | null;
    longitude?: number | null;
    updatedAt?: string | null;
  };
};

export type SelectedServiceMatchInput = {
  categoryId: string;
  categoryName: string;
  subCategory: Pick<ServiceSubCategory, 'id' | '_id' | 'name' | 'price'> & {
    code?: string;
  };
};

export type OrderStatus =
  | 'Pending'
  | 'Accepted'
  | 'In Transit'
  | 'In Progress'
  | 'Done By Agent'
  | 'Done'
  | 'Completed'
  | 'Canceled'
  | string;

export type OrderRecord = {
  _id: string;
  orderId: string;
  transactionId?: string;
  agentId: string;
  agent?: string | null;
  agentName?: string;
  agentPhone?: string;
  customer?: {
    name?: string;
    phone?: string;
    email?: string;
    userId?: string;
  };
  taskCategoryIds?: string[];
  taskCategoryNames?: string[];
  taskTitle: string;
  taskDescription?: string;
  totalPrice: number;
  currency?: string;
  paymentMethod?: string;
  paymentStatus?: string;
  status: OrderStatus;
  location?: {
    address?: string;
    flat?: string;
    street?: string;
    cluster?: string;
    city?: string;
    state?: string;
    pincode?: string;
    country?: string;
    latitude?: number | null;
    longitude?: number | null;
  };
  scheduledDate?: string;
  scheduledTimeSlot?: string;
  createdAt?: string;
  updatedAt?: string;
};

export type CreateOrderPayload = {
  agentId: string;
  agentName?: string;
  agentPhone?: string;
  customer: {
    name: string;
    phone: string;
    email?: string;
    userId?: string;
  };
  taskCategoryIds: string[];
  taskCategoryNames: string[];
  taskTitle: string;
  taskDescription?: string;
  totalPrice: number;
  paymentMethod?: string;
  paymentStatus?: string;
  status?: string;
  location: {
    address: string;
    cluster?: string;
    city?: string;
    state?: string;
    pincode?: string;
    latitude?: number | null;
    longitude?: number | null;
  };
  scheduledTimeSlot?: string;
};

export type GetCustomerDataResult = {
  exists: boolean;
  status: CustomerStatus;
  comment: string;
  consumerID?: string;
  data: CustomerRecord | null;
};

export type UpdateCustomerDataPayload = {
  name: string;
  email: string;
  mobileNumber: string;
  alternateMobile?: string;
  alternateMobileNumber?: string;
  gender: 'Male' | 'Female' | 'Other';
  dateOfBirth: string;
  location: {
    address: string;
    contactName?: string;
    contactPhone?: string;
    lat?: number;
    long?: number;
  };
  savedAddresses?: CustomerSavedAddress[];
  photo?: string;
  comment?: string;
};

export type UpdateCustomerDataResult = {
  success: boolean;
  message: string;
  data: CustomerRecord | null;
};

export type GeocodeResult = {
  house?: string;
  road?: string;
  address?: string;
  street?: string;
  neighbourhood?: string;
  city?: string;
  state?: string;
  region?: string;
  country?: string;
  pincode?: string;
  postalCode?: string;
};

/** Formats a GeocodeResult into a single comma-separated readable address string. */
export function formatGeocodeAddress(
  geo: GeocodeResult | null | undefined,
): string {
  if (!geo) {
    return '';
  }
  const direct = geo.address?.trim();
  if (direct) {
    return direct;
  }
  const parts = [
    geo.house,
    geo.road,
    geo.street,
    geo.neighbourhood,
    geo.city,
    geo.state || geo.region,
    geo.pincode || geo.postalCode,
  ]
    .map(part => (typeof part === 'string' ? part.trim() : ''))
    .filter(Boolean);
  return Array.from(new Set(parts)).join(', ');
}

/** Strips formatting and leading Indian country code (+91) to a 10-digit number when applicable. */
export function normalizeMobileNumber(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return '';
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  if (digits.length === 10) {
    return digits;
  }
  return trimmed;
}

/** Formats DD/MM/YYYY into YYYY-MM-DD for the consumer API. */
export function formatDobToIso(dobDdmmyyyy: string): string {
  const cleaned = dobDdmmyyyy.replace(/\s+/g, '');
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(cleaned);
  if (!match) {
    return cleaned;
  }
  const [, day, month, year] = match;
  return `${year}-${month}-${day}`;
}

/** Formats YYYY-MM-DD (or ISO timestamp) into DD/MM/YYYY for the form input. */
export function formatIsoToDob(value: string): string {
  const trimmed = value.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    const [, year, month, day] = isoMatch;
    return `${day}/${month}/${year}`;
  }
  return trimmed;
}

/** Determines whether the Firebase user authenticated with Mobile, Google, or Email. */
export function getLoginMethod(user: User): LoginMethod {
  const providers = Array.isArray(user.providerData) ? user.providerData : [];
  if (providers.some(provider => provider?.providerId === 'phone')) {
    return 'mobile';
  }
  if (providers.some(provider => provider?.providerId === 'google.com')) {
    return 'google';
  }
  if (providers.some(provider => provider?.providerId === 'password')) {
    return 'email';
  }
  if (user.phoneNumber && !user.email) {
    return 'mobile';
  }
  if (user.email) {
    return 'google';
  }
  return 'mobile';
}

export function isCustomerBlocked(result: GetCustomerDataResult): boolean {
  return result.status.trim().toLowerCase() === 'blocked';
}

export function isCustomerNew(result: GetCustomerDataResult): boolean {
  return !result.exists || result.status.trim().toLowerCase() === 'new';
}

async function buildConsumerAuthHeaders(
  user: User,
  existingRecord?: CustomerRecord | null,
): Promise<Record<string, string>> {
  let token = user.uid;
  if (typeof user.getIdToken === 'function') {
    try {
      const idToken = await user.getIdToken();
      if (idToken) {
        token = idToken;
      }
    } catch {
      // Fall back to UID if Firebase ID token retrieval fails.
    }
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    Authorization: `Bearer ${token}`,
    'x-firebase-token': token,
    'x-firebase-uid': user.uid,
  };

  if (user.phoneNumber) {
    headers['x-user-phone'] = normalizeMobileNumber(user.phoneNumber);
  }
  if (user.email) {
    headers['x-user-email'] = user.email.trim().toLowerCase();
  }
  const existingId = existingRecord?._id || existingRecord?.id;
  if (existingId) {
    headers['x-user-id'] = existingId;
  }

  return headers;
}

/**
 * Checks if the customer exists in the consumers table and returns their
 * customerStatus, comment, and stored profile record.
 */
export async function getCustomerData(
  user: User,
  params?: {
    mobileNumber?: string | null;
    email?: string | null;
  },
): Promise<GetCustomerDataResult> {
  const rawPhone = params?.mobileNumber ?? user.phoneNumber;
  const rawEmail = params?.email ?? user.email;

  const queryParts: string[] = [];
  const normalizedPhone = rawPhone ? normalizeMobileNumber(rawPhone) : '';
  const trimmedEmail = rawEmail ? rawEmail.trim().toLowerCase() : '';

  if (normalizedPhone) {
    queryParts.push(`mobileNumber=${encodeURIComponent(normalizedPhone)}`);
  }
  if (trimmedEmail) {
    queryParts.push(`email=${encodeURIComponent(trimmedEmail)}`);
  }

  const queryString = queryParts.length > 0 ? `?${queryParts.join('&')}` : '';
  const url = `${API_BASE_URL}/api/consumers/getCustomerData${queryString}`;
  const headers = await buildConsumerAuthHeaders(user);

  const response = await fetchWithTimeout(url, {
    method: 'GET',
    headers,
  });

  if (response.status === 404) {
    return {
      exists: false,
      status: 'New',
      comment: '',
      data: null,
    };
  }

  const json = (await parseJsonSafe(response)) as Record<string, unknown> | null;

  if (!response.ok || !json) {
    const message =
      (json?.message as string | undefined) ||
      `Failed to fetch customer status (HTTP ${response.status}).`;
    throw new Error(message);
  }

  if (json.success === false && json.exists === undefined && json.isPresent === undefined) {
    throw new Error((json.message as string | undefined) || 'Failed to fetch customer status.');
  }

  const data = (json.data as CustomerRecord | null | undefined) ?? null;
  const exists = Boolean(json.exists ?? json.isPresent ?? data);
  const rawStatus =
    (json.customerStatus as string | undefined) ??
    (json.status as string | undefined) ??
    data?.customerStatus ??
    data?.status ??
    (exists ? 'Active' : 'New');
  const comment =
    (json.comment as string | undefined) ??
    data?.comment ??
    (json.reason as string | undefined) ??
    '';
  const consumerID =
    (json.consumerID as string | undefined) ?? data?.consumerID ?? undefined;

  return {
    exists,
    status: rawStatus,
    comment,
    consumerID,
    data,
  };
}

/**
 * Updates the logged-in customer's profile in the consumers table via
 * PUT /api/consumers/updateCustomerData.
 */
export async function updateCustomerData(
  user: User,
  payload: UpdateCustomerDataPayload,
  existingRecord?: CustomerRecord | null,
): Promise<UpdateCustomerDataResult> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(await buildConsumerAuthHeaders(user, existingRecord)),
  };

  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/consumers/updateCustomerData`,
    {
      method: 'PUT',
      headers,
      body: JSON.stringify(payload),
    },
  );

  const json = (await parseJsonSafe(response)) as Record<string, unknown> | null;

  if (!response.ok || json?.success === false) {
    const message =
      (json?.message as string | undefined) ||
      `Failed to update customer profile (HTTP ${response.status}).`;
    throw new Error(message);
  }

  return {
    success: true,
    message: (json?.message as string | undefined) || 'Customer data updated successfully.',
    data: (json?.data as CustomerRecord | null | undefined) ?? null,
  };
}

async function reverseGeocodeNominatimFallback(
  latitude: number,
  longitude: number,
): Promise<GeocodeResult | null> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      String(latitude),
    )}&lon=${encodeURIComponent(String(longitude))}&addressdetails=1`;
    const response = await fetchWithTimeout(
      url,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': 'KweeckoConsumerApp/2.0',
        },
      },
      10000,
    );
    if (!response.ok) {
      return null;
    }
    const json = (await parseJsonSafe(response)) as {
      display_name?: string;
      address?: {
        house_number?: string;
        road?: string;
        neighbourhood?: string;
        suburb?: string;
        city?: string;
        town?: string;
        village?: string;
        state_district?: string;
        state?: string;
        postcode?: string;
        country?: string;
      };
    } | null;
    if (!json) {
      return null;
    }
    const addr = json.address || {};
    const mapped: GeocodeResult = {
      house: addr.house_number || '',
      road: addr.road || '',
      street: addr.road || addr.suburb || '',
      neighbourhood: addr.neighbourhood || addr.suburb || '',
      city: addr.city || addr.town || addr.village || addr.state_district || '',
      state: addr.state || '',
      postalCode: addr.postcode || '',
      pincode: addr.postcode || '',
      country: addr.country || '',
      address: json.display_name || '',
    };
    return formatGeocodeAddress(mapped) ? mapped : null;
  } catch {
    return null;
  }
}

/** Reverse-geocodes GPS coordinates using GET /api/location/geocode with Nominatim fallback. */
export async function reverseGeocode(
  latitude: number,
  longitude: number,
): Promise<GeocodeResult | null> {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }

  let primary: GeocodeResult | null = null;
  try {
    const url = `${API_BASE_URL}/api/location/geocode?lat=${encodeURIComponent(
      String(latitude),
    )}&lng=${encodeURIComponent(String(longitude))}`;
    const response = await fetchWithTimeout(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (response.ok) {
      const json = (await parseJsonSafe(response)) as Record<
        string,
        unknown
      > | null;
      if (json && json.success !== false) {
        const candidate =
          (json.data as GeocodeResult | null | undefined) ??
          (typeof json.address === 'string' || typeof json.city === 'string'
            ? (json as unknown as GeocodeResult)
            : null);
        if (candidate && formatGeocodeAddress(candidate)) {
          return candidate;
        }
        primary = candidate ?? null;
      }
    }
  } catch {
    primary = null;
  }

  const fallback = await reverseGeocodeNominatimFallback(latitude, longitude);
  return fallback ?? primary;
}

/**
 * Fetches all parent service categories and their nested child subcategories
 * directly from MongoDB via GET /api/categories.
 */
export async function getServiceCategories(): Promise<ServiceCategory[]> {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/categories`,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'Cache-Control': 'no-cache',
      },
    },
    35000,
  );

  const json = (await parseJsonSafe(response)) as Record<string, unknown> | null;

  if (!response.ok || !json || json.success === false) {
    const message =
      (json?.message as string | undefined) ||
      `Failed to load services (HTTP ${response.status}).`;
    throw new Error(message);
  }

  return Array.isArray(json.data) ? (json.data as ServiceCategory[]) : [];
}

/** Resolves relative backend media paths (e.g. `/uploads/...`) to full URLs. */
export function resolveMediaUrl(pathOrUrl?: string | null): string | null {
  const trimmed = pathOrUrl?.trim();
  if (!trimmed) {
    return null;
  }
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('file://')
  ) {
    return trimmed;
  }
  return `${API_BASE_URL}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

/** Returns true if an agent record is Active and currently On Duty. */
export function isAgentActiveAndOnDuty(agent: AgentRecord): boolean {
  const userType = (agent.userType || '').trim().toLowerCase();
  if (userType === 'admin' || userType === 'consumer') {
    return false;
  }
  const isAgentRole =
    userType === 'partner' ||
    userType === 'agent' ||
    Boolean(agent.agentId);
  if (!isAgentRole) {
    return false;
  }

  const isActive = (agent.status || '').trim().toLowerCase() === 'active';
  const isOnDuty = Boolean(agent.availability ?? agent.availabilty);
  return isActive && isOnDuty;
}

/** Returns true if an agent offers a single selected service item. */
export function doesAgentProvideSingleService(
  agent: AgentRecord,
  item: SelectedServiceMatchInput,
): boolean {
  const selectedCats = Array.isArray(agent.selectedCategories)
    ? agent.selectedCategories
    : [];

  if (selectedCats.length > 0) {
    const targetCatName = item.categoryName.trim().toLowerCase();
    const matchedCat = selectedCats.find(
      cat =>
        (cat.categoryId && cat.categoryId === item.categoryId) ||
        (cat.categoryName &&
          cat.categoryName.trim().toLowerCase() === targetCatName),
    );
    if (!matchedCat) {
      return false;
    }

    const catSubs = Array.isArray(matchedCat.subCategories)
      ? matchedCat.subCategories
      : [];
    if (catSubs.length === 0) {
      return true;
    }

    const targetSubId = item.subCategory.id || item.subCategory._id || '';
    const targetSubName = item.subCategory.name.trim().toLowerCase();
    return catSubs.some(sub => {
      if (sub.selected === false) {
        return false;
      }
      if (targetSubId && sub.subCategoryId === targetSubId) {
        return true;
      }
      return Boolean(
        sub.name && sub.name.trim().toLowerCase() === targetSubName,
      );
    });
  }

  const tradePool = [
    agent.service,
    agent.role,
    ...(Array.isArray(agent.professions) ? agent.professions : []),
  ]
    .filter((v): v is string => Boolean(v && v.trim()))
    .map(v => v.trim().toLowerCase());

  const agentSubList = Array.isArray(agent.subCategories)
    ? agent.subCategories.map(s => s.trim().toLowerCase())
    : [];

  const targetCatName = item.categoryName.trim().toLowerCase();
  const catMatches = tradePool.some(
    trade =>
      trade === targetCatName ||
      trade.includes(targetCatName) ||
      targetCatName.includes(trade),
  );
  if (!catMatches) {
    return false;
  }

  if (agentSubList.length > 0) {
    const targetSubName = item.subCategory.name.trim().toLowerCase();
    return agentSubList.some(
      sub => sub === targetSubName || sub.includes(targetSubName),
    );
  }
  return true;
}

/** Evaluates full vs partial service coverage for an agent against selected services. */
export function getAgentServiceMatch<T extends SelectedServiceMatchInput>(
  agent: AgentRecord,
  selectedItems: T[],
): {
  matchedItems: T[];
  missingItems: T[];
  totalSelected: number;
  matchedCount: number;
  isFullMatch: boolean;
  isPartialMatch: boolean;
  matchesAny: boolean;
} {
  if (selectedItems.length === 0) {
    return {
      matchedItems: [],
      missingItems: [],
      totalSelected: 0,
      matchedCount: 0,
      isFullMatch: true,
      isPartialMatch: false,
      matchesAny: true,
    };
  }

  const matchedItems: T[] = [];
  const missingItems: T[] = [];
  for (const item of selectedItems) {
    if (doesAgentProvideSingleService(agent, item)) {
      matchedItems.push(item);
    } else {
      missingItems.push(item);
    }
  }

  const totalSelected = selectedItems.length;
  const matchedCount = matchedItems.length;
  return {
    matchedItems,
    missingItems,
    totalSelected,
    matchedCount,
    isFullMatch: matchedCount === totalSelected,
    isPartialMatch: matchedCount > 0 && matchedCount < totalSelected,
    matchesAny: matchedCount > 0,
  };
}

/** Returns true if the agent provides every service selected by the consumer. */
export function doesAgentProvideServices(
  agent: AgentRecord,
  selectedItems: SelectedServiceMatchInput[],
): boolean {
  return getAgentServiceMatch(agent, selectedItems).isFullMatch;
}

/** Computes the DB price for a single selected service on an agent. */
export function getSingleServiceEstimate(
  agent: AgentRecord,
  item: SelectedServiceMatchInput,
): number {
  const selectedCats = Array.isArray(agent.selectedCategories)
    ? agent.selectedCategories
    : [];

  const targetCatName = item.categoryName.trim().toLowerCase();
  const matchedCat = selectedCats.find(
    cat =>
      (cat.categoryId && cat.categoryId === item.categoryId) ||
      (cat.categoryName &&
        cat.categoryName.trim().toLowerCase() === targetCatName),
  );
  if (matchedCat) {
    const targetSubId = item.subCategory.id || item.subCategory._id || '';
    const targetSubName = item.subCategory.name.trim().toLowerCase();
    const matchedSub = (matchedCat.subCategories || []).find(
      sub =>
        (targetSubId && sub.subCategoryId === targetSubId) ||
        (sub.name && sub.name.trim().toLowerCase() === targetSubName),
    );
    if (typeof matchedSub?.price === 'number' && matchedSub.price > 0) {
      return matchedSub.price;
    }
    if (typeof matchedCat.price === 'number' && matchedCat.price > 0) {
      return matchedCat.price;
    }
  }
  if (typeof item.subCategory.price === 'number' && item.subCategory.price > 0) {
    return item.subCategory.price;
  }
  return typeof agent.visitingCharges === 'number' ? agent.visitingCharges : 0;
}

/** Computes total estimated price for the consumer's selected services from an agent's DB rates. */
export function getAgentServiceEstimate(
  agent: AgentRecord,
  selectedItems: SelectedServiceMatchInput[],
): number {
  return selectedItems.reduce(
    (sum, item) => sum + getSingleServiceEstimate(agent, item),
    0,
  );
}

/** Computes real distance (km) and ETA (mins) between consumer & agent coordinates when available. */
export function getAgentDistanceAndEta(
  agent: AgentRecord,
  customer: CustomerRecord | null,
): { distanceKm: number | null; etaMins: number | null } {
  const custLat = customer?.location?.lat ?? customer?.location?.latitude;
  const custLng = customer?.location?.long ?? customer?.location?.longitude;
  const agentLat =
    agent.livelocation?.lat ??
    agent.livelocation?.latitude ??
    agent.location?.latitude;
  const agentLng =
    agent.livelocation?.long ??
    agent.livelocation?.longitude ??
    agent.location?.longitude;

  if (
    typeof custLat !== 'number' ||
    typeof custLng !== 'number' ||
    typeof agentLat !== 'number' ||
    typeof agentLng !== 'number'
  ) {
    return { distanceKm: null, etaMins: null };
  }

  const distanceKm = calculateDistanceKm(custLat, custLng, agentLat, agentLng);
  const etaMins = Math.max(4, Math.round(4 + distanceKm * 3));
  return { distanceKm, etaMins };
}

/** Haversine distance in kilometres between two lat/lng points. */
export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
}

/**
 * Fetches all agents/partners from MongoDB via GET /api/users.
 */
export async function getAgents(): Promise<AgentRecord[]> {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/users`,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'Cache-Control': 'no-cache',
      },
    },
    35000,
  );

  const json = (await parseJsonSafe(response)) as Record<string, unknown> | null;

  if (!response.ok || !json || json.success === false) {
    const message =
      (json?.message as string | undefined) ||
      `Failed to load available agents (HTTP ${response.status}).`;
    throw new Error(message);
  }

  return Array.isArray(json.data) ? (json.data as AgentRecord[]) : [];
}

/**
 * Creates a new order assigned to the chosen agent via POST /api/orders.
 */
export async function createOrder(
  payload: CreateOrderPayload,
): Promise<OrderRecord> {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/orders`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    },
    35000,
  );

  const json = (await parseJsonSafe(response)) as Record<string, unknown> | null;

  if (!response.ok || !json || json.success === false || !json.data) {
    const message =
      (json?.message as string | undefined) ||
      `Failed to create order (HTTP ${response.status}).`;
    throw new Error(message);
  }

  return json.data as OrderRecord;
}

/**
 * Fetches a single order by MongoDB _id or human-readable orderId via GET /api/orders/:id.
 */
export async function getOrderById(orderId: string): Promise<OrderRecord> {
  const cleanId = encodeURIComponent(orderId.trim());
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/orders/${cleanId}`,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'Cache-Control': 'no-cache',
      },
    },
    20000,
  );

  const json = (await parseJsonSafe(response)) as Record<string, unknown> | null;

  if (!response.ok || !json || json.success === false || !json.data) {
    const message =
      (json?.message as string | undefined) ||
      `Failed to retrieve order status (HTTP ${response.status}).`;
    throw new Error(message);
  }

  return json.data as OrderRecord;
}

/**
 * Updates an order's status and payment fields via PUT /api/orders/:id.
 */
export async function updateConsumerOrder(
  orderId: string,
  user: User,
  customer: CustomerRecord | null,
  updates: {
    status?: string;
    paymentStatus?: string;
    paymentMethod?: string;
    transactionId?: string;
    role?: string;
  },
): Promise<OrderRecord> {
  const cleanId = encodeURIComponent(orderId.trim());
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(await buildConsumerAuthHeaders(user, customer)),
  };

  const phone = normalizeMobileNumber(
    customer?.mobileNumber || user.phoneNumber || '',
  );
  if (phone) {
    headers['x-user-phone'] = phone;
  }

  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/orders/${cleanId}`,
    {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        ...updates,
        role: updates.role || 'consumer',
      }),
    },
    25000,
  );

  const json = (await parseJsonSafe(response)) as Record<string, unknown> | null;

  if (!response.ok || !json || json.success === false || !json.data) {
    const message =
      (json?.message as string | undefined) ||
      `Failed to update order (HTTP ${response.status}).`;
    throw new Error(message);
  }

  return json.data as OrderRecord;
}

/**
 * Fetches real orders placed by the logged-in consumer from GET /api/orders.
 */
export async function getCustomerOrders(
  customerPhone: string,
): Promise<OrderRecord[]> {
  const cleanPhone = normalizeMobileNumber(customerPhone);
  if (!cleanPhone) {
    return [];
  }
  const url = `${API_BASE_URL}/api/orders?customerPhone=${encodeURIComponent(
    cleanPhone,
  )}&limit=30`;

  const response = await fetchWithTimeout(
    url,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'Cache-Control': 'no-cache',
      },
    },
    25000,
  );

  const json = (await parseJsonSafe(response)) as Record<string, unknown> | null;

  if (!response.ok || !json || json.success === false) {
    const message =
      (json?.message as string | undefined) ||
      `Failed to load orders (HTTP ${response.status}).`;
    throw new Error(message);
  }

  return Array.isArray(json.data) ? (json.data as OrderRecord[]) : [];
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  if (typeof AbortController === 'undefined') {
    return fetch(url, init);
  }
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if ((err as { name?: string } | null)?.name === 'AbortError') {
      throw new Error('Request timed out. Please check your internet connection.');
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function parseJsonSafe(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}
