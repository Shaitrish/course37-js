'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

/** Same behaviour as the Course37 portal: remembered choice, else the system setting. */
type DarkModeContextType = { isDarkMode: boolean; toggleDarkMode: () => void };

const DarkModeContext = createContext<DarkModeContextType>({ isDarkMode: false, toggleDarkMode: () => {} });

export function DarkModeProvider({ children }: { children: React.ReactNode }) {
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const saved = localStorage.getItem('darkMode');
    setIsDarkMode(saved ? saved === 'true' : window.matchMedia('(prefers-color-scheme: dark)').matches);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    document.documentElement.classList.toggle('dark', isDarkMode);
    // Keep the browser's own colour scheme in step, or autofilled inputs get
    // light-mode colours on a dark page (and the other way round).
    document.documentElement.style.colorScheme = isDarkMode ? 'dark' : 'light';
    localStorage.setItem('darkMode', String(isDarkMode));
  }, [isDarkMode, mounted]);

  return (
    <DarkModeContext.Provider value={{ isDarkMode: mounted && isDarkMode, toggleDarkMode: () => setIsDarkMode((v) => !v) }}>
      {children}
    </DarkModeContext.Provider>
  );
}

export const useDarkMode = () => useContext(DarkModeContext);

export function DarkModeToggle() {
  const { isDarkMode, toggleDarkMode } = useDarkMode();
  return (
    <button
      type="button"
      onClick={toggleDarkMode}
      className="inline-flex size-9 items-center justify-center rounded-md transition-colors hover:bg-muted"
      title={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-label={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      {isDarkMode ? <Sun className="size-4 text-orange-500" /> : <Moon className="size-4 text-slate-700 dark:text-slate-300" />}
    </button>
  );
}
