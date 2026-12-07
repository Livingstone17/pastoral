import { useState } from 'react';
import { useStore } from '../store';
import type { FontSize } from '../types';

const FONT_SIZE_OPTIONS: { id: FontSize; label: string; size: number }[] = [
  { id: 'small', label: 'Small', size: 14 },
  { id: 'normal', label: 'Normal', size: 16 },
  { id: 'large', label: 'Large', size: 18 },
  { id: 'xlarge', label: 'Extra Large', size: 20 },
];

interface Props {
  /** When set, shows a back button (More tab sub-screen). */
  onBack?: () => void;
}

export default function Settings({ onBack }: Props) {
  const {
    fontSize,
    setFontSize,
    darkMode,
    setDarkMode,
    autoDarkMode,
    setAutoDarkMode,
    followUpNotificationsEnabled,
    setFollowUpNotificationsEnabled,
  } = useStore();
  const [reminderError, setReminderError] = useState('');

  async function handleFollowUpNotificationsToggle() {
    setReminderError('');
    try {
      const enabled = await setFollowUpNotificationsEnabled(!followUpNotificationsEnabled);
      if (!enabled) {
        setReminderError(
          typeof Notification === 'undefined'
            ? 'This browser does not support device notifications.'
            : 'Notifications are blocked. Allow them in your browser or device settings, then try again.',
        );
      }
    } catch (error) {
      console.error('Unable to enable follow-up notifications:', error);
      setReminderError('Could not update notification permission. Please try again.');
    }
  }

  function handleAutoDarkToggle() {
    if (!autoDarkMode) {
      // Enabling auto mode — request location permission
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          () => {
            setAutoDarkMode(true);
          },
          () => {
            alert('Location access is needed for automatic dark mode. You can enable it in your browser settings.');
          },
        );
      } else {
        alert('Your browser does not support geolocation.');
      }
    } else {
      setAutoDarkMode(false);
    }
  }

  return (
    <div className="flex h-full flex-col overflow-hidden bg-parchment">
      {/* Header */}
      <div className="safe-top shrink-0 px-5 pb-5">
        <div className="flex items-center gap-2.5">
          {onBack && (
            <button
              onClick={onBack}
              aria-label="Back"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-warm-border bg-white text-bark shadow-sm transition-all active:scale-95"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15,18 9,12 15,6" />
              </svg>
            </button>
          )}
          <h1 className="font-serif text-2xl font-semibold text-ink">Settings</h1>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 pb-6">
        {/* Appearance */}
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-ink">
          Appearance
        </p>
        <div className="mb-6 rounded-2xl border border-warm-border bg-white shadow-sm">
          <button
            onClick={() => setDarkMode(!darkMode)}
            role="switch"
            aria-checked={darkMode}
            className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left transition-colors hover:bg-sand/30"
          >
            <span className="flex items-center gap-3.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sand text-bark">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />
                </svg>
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium text-ink">Dark Mode</span>
                <span className="block text-xs text-muted-ink">Use a darker color scheme</span>
              </span>
            </span>
            <span
              className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${
                darkMode ? 'bg-bark' : 'border border-warm-border bg-sand'
              }`}
            >
              <span
                className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                  darkMode ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </span>
          </button>

          {/* Auto Dark Mode */}
          <button
            onClick={handleAutoDarkToggle}
            role="switch"
            aria-checked={autoDarkMode}
            className="flex w-full items-center justify-between gap-3 border-t border-warm-border px-4 py-4 text-left transition-colors hover:bg-sand/30"
          >
            <span className="flex items-center gap-3.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sand text-bark">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="5" />
                  <line x1="12" y1="1" x2="12" y2="3" />
                  <line x1="12" y1="21" x2="12" y2="23" />
                  <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                  <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                  <line x1="1" y1="12" x2="3" y2="12" />
                  <line x1="21" y1="12" x2="23" y2="12" />
                  <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                  <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
                </svg>
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium text-ink">Auto Dark Mode</span>
                <span className="block text-xs text-muted-ink">Switch at sunset / sunrise</span>
              </span>
            </span>
            <span
              className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${
                autoDarkMode ? 'bg-bark' : 'border border-warm-border bg-sand'
              }`}
            >
              <span
                className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                  autoDarkMode ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </span>
          </button>
        </div>

        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-ink">
          Reminders
        </p>
        <div className="mb-6 rounded-2xl border border-warm-border bg-white shadow-sm">
          <button
            onClick={handleFollowUpNotificationsToggle}
            role="switch"
            aria-checked={followUpNotificationsEnabled}
            className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left transition-colors hover:bg-sand/30"
          >
            <span className="min-w-0">
              <span className="block text-sm font-medium text-ink">Follow-up notifications</span>
              <span className="block text-xs text-muted-ink">
                Device alerts while Pastoral is open
              </span>
            </span>
            <span
              className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${
                followUpNotificationsEnabled ? 'bg-bark' : 'border border-warm-border bg-sand'
              }`}
            >
              <span
                className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                  followUpNotificationsEnabled ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </span>
          </button>
          {reminderError && (
            <p role="alert" className="px-4 pb-4 text-xs text-red-700">{reminderError}</p>
          )}
        </div>

        {/* Text Size */}
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-ink">Text Size</p>
        <div className="rounded-2xl border border-warm-border bg-white p-2 shadow-sm">
          {FONT_SIZE_OPTIONS.map((opt) => {
            const active = fontSize === opt.id;
            return (
              <button
                key={opt.id}
                onClick={() => setFontSize(opt.id)}
                className={`flex w-full items-center justify-between rounded-xl px-4 py-3 transition-colors ${
                  active ? 'bg-sand/60' : 'hover:bg-sand/30'
                }`}
              >
                <span className="flex items-center gap-4">
                  <span
                    className="font-serif font-semibold text-bark"
                    style={{ fontSize: opt.size }}
                  >
                    Aa
                  </span>
                  <span
                    className={`text-sm ${active ? 'font-medium text-ink' : 'text-muted-ink'}`}
                  >
                    {opt.label}
                  </span>
                </span>
                {active && (
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="var(--color-bark)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="shrink-0"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-muted-ink">Applies to all text across the app.</p>

        {/* Live preview */}
        <div className="mt-6 rounded-2xl border border-warm-border bg-white p-5 shadow-sm">
          <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-ink">
            Preview
          </p>
          <p className="font-serif text-lg font-semibold text-ink">Psalm 23:1</p>
          <p className="mt-1.5 leading-relaxed text-ink">
            The Lord is my shepherd; I shall not want. He maketh me to lie down in green pastures:
            he leadeth me beside the still waters.
          </p>
        </div>
      </div>
    </div>
  );
}
