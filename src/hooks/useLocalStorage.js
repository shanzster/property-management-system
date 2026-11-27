import { useState, useEffect } from 'react';

/**
 * Like useState, but persists the value to localStorage under `key`.
 */
export function useLocalStorage(key, initialValue) {
  const [value, setValue] = useState(() => {
    try {
      const stored = window.localStorage.getItem(key);
      return stored !== null ? JSON.parse(stored) : initialValue;
    } catch {
      return initialValue;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // storage unavailable (private mode, quota, etc.) - ignore
    }
  }, [key, value]);

  return [value, setValue];
}
