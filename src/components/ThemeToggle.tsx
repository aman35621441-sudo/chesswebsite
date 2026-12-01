import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';

interface ThemeToggleProps {
  compact?: boolean;
  className?: string;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ compact = false, className = '' }) => {
  const { isLight, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={isLight ? 'Switch to Dark Theme' : 'Switch to Light Theme'}
      aria-label={isLight ? 'Switch to Dark Theme' : 'Switch to Light Theme'}
      className={`ckc-theme-toggle inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:border-white/45 hover:bg-white/15 ${className}`}
    >
      {isLight ? (
        <>
          <Moon className="h-3.5 w-3.5 text-slate-700" />
          {!compact && <span>Dark</span>}
        </>
      ) : (
        <>
          <Sun className="h-3.5 w-3.5 text-amber-300" />
          {!compact && <span>Light</span>}
        </>
      )}
    </button>
  );
};
