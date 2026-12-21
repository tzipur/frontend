import { useState, useEffect } from 'react';
import { deviceStore } from '../lib/deviceStore';

export function useDarkMode() {
  const [isDark, setIsDark] = useState(() => {
    return deviceStore.local.get('theme') === 'dark';
  });

  useEffect(() => {
    const root = window.document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      deviceStore.local.set('theme', 'dark');
    } else {
      root.classList.remove('dark');
      deviceStore.local.set('theme', 'light');
    }
  }, [isDark]);

  const toggle = () => setIsDark(!isDark);

  return { isDark, toggle };
}
