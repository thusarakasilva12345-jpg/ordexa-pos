/**
 * Centralized API Configuration
 * 
 * This file ensures consistent API URL handling across all API clients.
 * It automatically handles the /api path based on the environment.
 */

// Get the base URL from environment variables
const getBaseUrl = (): string => {
  const envUrl = import.meta.env.VITE_API_URL;

  if (!envUrl) {
    // Default to local Express backend
    return 'http://localhost:3000';
  }

  return envUrl;
};

/**
 * Get the API base URL WITH /api path
 * Use this for endpoints that need the /api prefix
 */
export const getApiUrl = (): string => {
  const baseUrl = getBaseUrl();

  // If it already ends with /api, return as is
  if (baseUrl.endsWith('/api')) {
    return baseUrl;
  }

  // Otherwise, add /api
  return `${baseUrl}/api`;
};

/**
 * Get the raw base URL WITHOUT /api path
 * Use this for endpoints that don't need the /api prefix
 */
export const getBaseApiUrl = (): string => {
  const baseUrl = getBaseUrl();

  // Remove /api if it exists
  return baseUrl.replace(/\/api$/, '');
};

/**
 * Create authenticated headers
 */
export const getAuthHeaders = (): HeadersInit => {
  const token = localStorage.getItem('cafe_token');

  return {
    'Content-Type': 'application/json',
    ...(token && { 'Authorization': `Bearer ${token}` })
  };
};

/**
 * Make an authenticated API request
 */
export const apiRequest = async <T>(
  endpoint: string,
  options?: RequestInit
): Promise<T> => {
  const url = endpoint.startsWith('/api')
    ? `${getBaseApiUrl()}${endpoint}`
    : `${getApiUrl()}${endpoint}`;

  const response = await fetch(url, {
    ...options,
    headers: {
      ...getAuthHeaders(),
      ...options?.headers,
    },
  });

  if (!response.ok) {
    throw new Error(`API request failed: ${response.statusText}`);
  }

  return response.json();
};

// Export a single default config object
export default {
  getApiUrl,
  getBaseApiUrl,
  getAuthHeaders,
  apiRequest,
};
