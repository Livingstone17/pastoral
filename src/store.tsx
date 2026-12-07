import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import type { User, CalendarEvent, Note, Message, Series, Contact, FollowUp, FontSize } from './types';
import { SEED_EVENTS, SEED_NOTES, SEED_MESSAGES, SEED_SERIES, SEED_CONTACTS } from './seed';
import { auth, db } from './firebase';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  query,
  where,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  type QuerySnapshot,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';

function uid() {
  return crypto.randomUUID();
}

function cleanDoc<T extends Record<string, any>>(obj: T): Record<string, any> {
  const clean: Record<string, any> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      clean[key] = value;
    }
  }
  return clean;
}

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage errors
  }
}

interface StoreCtx {
  user: User | null;
  authLoading: boolean;
  events: CalendarEvent[];
  notes: Note[];
  messages: Message[];
  series: Series[];
  contacts: Contact[];
  followUps: FollowUp[];
  followUpNotificationsEnabled: boolean;
  setFollowUpNotificationsEnabled: (enabled: boolean) => Promise<boolean>;
  fontSize: FontSize;
  setFontSize: (size: FontSize) => void;
  darkMode: boolean;
  setDarkMode: (on: boolean) => void;
  autoDarkMode: boolean;
  setAutoDarkMode: (on: boolean) => void;
  login: (email: string, password: string) => Promise<string | null>;
  signup: (name: string, email: string, password: string) => Promise<string | null>;
  logout: () => Promise<void>;
  addEvent: (e: Omit<CalendarEvent, 'id'>) => void;
  updateEvent: (e: CalendarEvent) => void;
  deleteEvent: (id: string) => void;
  addNote: (n: Omit<Note, 'id' | 'createdAt' | 'updatedAt'>) => void;
  updateNote: (n: Note) => void;
  deleteNote: (id: string) => void;
  addMessage: (m: Omit<Message, 'id'> & { id?: string }) => void;
  updateMessage: (m: Message) => void;
  deleteMessage: (id: string) => void;
  addContact: (c: Omit<Contact, 'id'>) => void;
  updateContact: (c: Contact) => void;
  deleteContact: (id: string) => void;
  addFollowUp: (followUp: Omit<FollowUp, 'id' | 'createdAt'>) => void;
  updateFollowUp: (followUp: FollowUp) => void;
  deleteFollowUp: (id: string) => void;
}

// Apply the saved text-size preference before first paint (module scope runs
// before React renders) so a reload doesn't flash the default font size.
const initialFontSize = load<FontSize>('shepherd_font_size', 'normal');
if (typeof document !== 'undefined') {
  document.documentElement.classList.add(`fs-${initialFontSize}`);
}

// Saved dark-mode preference, falling back to the system color scheme.
const initialDarkMode = (() => {
  const saved = load<boolean | null>('shepherd_dark_mode', null);
  if (saved !== null) return saved;
  return (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches === true
  );
})();
if (typeof document !== 'undefined') {
  document.documentElement.classList.toggle('dark', initialDarkMode);
}

const Ctx = createContext<StoreCtx | null>(null);

export function useStore() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useStore must be used within StoreProvider');
  return ctx;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => load('shepherd_user', null));
  const [events, setEvents] = useState<CalendarEvent[]>(() =>
    load('shepherd_events', SEED_EVENTS),
  );
  const [notes, setNotes] = useState<Note[]>(() => load('shepherd_notes', SEED_NOTES));
  const [messages, setMessages] = useState<Message[]>(() =>
    load('shepherd_messages', SEED_MESSAGES),
  );
  const [series, setSeries] = useState<Series[]>(() => load('shepherd_series', SEED_SERIES));
  const [contacts, setContacts] = useState<Contact[]>(() =>
    load('shepherd_contacts', SEED_CONTACTS),
  );
  const [followUps, setFollowUps] = useState<FollowUp[]>(() => load('shepherd_follow_ups', []));
  const [followUpNotificationsEnabled, setFollowUpNotificationsEnabledState] = useState<boolean>(
    () => load('shepherd_follow_up_notifications', false),
  );
  const [fontSize, setFontSizeState] = useState<FontSize>(initialFontSize);
  const [darkMode, setDarkModeState] = useState<boolean>(initialDarkMode);
  const [autoDarkMode, setAutoDarkModeState] = useState<boolean>(() =>
    load<boolean>('shepherd_auto_dark_mode', false),
  );
  const [authLoading, setAuthLoading] = useState(true);

  // Firebase Auth state listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser: FirebaseUser | null) => {
      if (fbUser) {
        const pastorUser: User = {
          id: fbUser.uid,
          name: fbUser.displayName || 'Pastor',
          email: fbUser.email || '',
          role: 'Senior Pastor',
          denomination: 'Presbyterian',
          preferredTranslation: 'ESV',
        };
        setUser(pastorUser);
      } else {
        // Firebase session ended (sign-out, token revocation, expiry)
        setUser(null);
      }
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  // Sync to localStorage
  useEffect(() => {
    save('shepherd_user', user);
  }, [user]);
  useEffect(() => {
    save('shepherd_events', events);
  }, [events]);
  useEffect(() => {
    save('shepherd_notes', notes);
  }, [notes]);
  useEffect(() => {
    save('shepherd_messages', messages);
  }, [messages]);
  useEffect(() => {
    save('shepherd_follow_ups', followUps);
  }, [followUps]);
  useEffect(() => {
    save('shepherd_follow_up_notifications', followUpNotificationsEnabled);
  }, [followUpNotificationsEnabled]);

  // Text-size preference: persist on this device and apply to the root
  // element so every rem-based text utility scales app-wide.
  useEffect(() => {
    save('shepherd_font_size', fontSize);
    const el = document.documentElement;
    el.classList.remove('fs-small', 'fs-normal', 'fs-large', 'fs-xlarge');
    el.classList.add(`fs-${fontSize}`);
  }, [fontSize]);

  useEffect(() => {
    save('shepherd_dark_mode', darkMode);
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    save('shepherd_auto_dark_mode', autoDarkMode);
  }, [autoDarkMode]);

  // Sync Firestore collections when authenticated
  useEffect(() => {
    if (!user) return;

    // Demo mode keeps its seeded data. Only real Firebase accounts
    // reset local state and subscribe to their own Firestore data.
    if (auth.app.options.apiKey === 'demo-api-key') return;

    // Reset stub data for authenticated user
    setEvents([]);
    setNotes([]);
    setMessages([]);
    setSeries([]);
    setContacts([]);
    setFollowUps([]);

    try {
      const eventsQ = query(collection(db, 'events'), where('userId', '==', user.id));
      const unsubEvents = onSnapshot(
        eventsQ,
        (snap: QuerySnapshot<DocumentData>) => {
          const list: CalendarEvent[] = snap.docs.map(
            (d: QueryDocumentSnapshot<DocumentData>) =>
              ({ ...(d.data() as CalendarEvent), id: d.id }),
          );
          setEvents(list);
        },
        () => { },
      );

      const notesQ = query(collection(db, 'notes'), where('userId', '==', user.id));
      const unsubNotes = onSnapshot(
        notesQ,
        (snap: QuerySnapshot<DocumentData>) => {
          const list: Note[] = snap.docs.map(
            (d: QueryDocumentSnapshot<DocumentData>) =>
              ({ ...(d.data() as Note), id: d.id }),
          );
          setNotes(list);
        },
        () => { },
      );

      const messagesQ = query(collection(db, 'messages'), where('userId', '==', user.id));
      const unsubMessages = onSnapshot(
        messagesQ,
        (snap: QuerySnapshot<DocumentData>) => {
          const list: Message[] = snap.docs.map(
            (d: QueryDocumentSnapshot<DocumentData>) =>
              ({ ...(d.data() as Message), id: d.id }),
          );
          setMessages(list);
        },
        () => { },
      );

      const seriesQ = query(collection(db, 'series'), where('userId', '==', user.id));
      const unsubSeries = onSnapshot(
        seriesQ,
        (snap: QuerySnapshot<DocumentData>) => {
          const list: Series[] = snap.docs.map(
            (d: QueryDocumentSnapshot<DocumentData>) =>
              ({ ...(d.data() as Series), id: d.id }),
          );
          setSeries(list);
        },
        () => { },
      );

      const contactsQ = query(collection(db, 'contacts'), where('userId', '==', user.id));
      const unsubContacts = onSnapshot(
        contactsQ,
        (snap: QuerySnapshot<DocumentData>) => {
          const list: Contact[] = snap.docs.map(
            (d: QueryDocumentSnapshot<DocumentData>) =>
              ({ ...(d.data() as Contact), id: d.id }),
          );
          setContacts(list);
        },
        () => { },
      );

      const followUpsQ = query(collection(db, 'followUps'), where('userId', '==', user.id));
      const unsubFollowUps = onSnapshot(
        followUpsQ,
        (snap: QuerySnapshot<DocumentData>) => {
          const list: FollowUp[] = snap.docs.map(
            (d: QueryDocumentSnapshot<DocumentData>) =>
              ({ ...(d.data() as FollowUp), id: d.id }),
          );
          setFollowUps(list);
        },
        (error) => {
          if (import.meta.env.DEV) console.error('Firestore followUps subscription error:', error.message);
        },
      );

      return () => {
        unsubEvents();
        unsubNotes();
        unsubMessages();
        unsubSeries();
        unsubContacts();
        unsubFollowUps();
      };
    } catch {
      // Fallback to local state if Firestore is unavailable
    }
  }, [user?.id]);

  const login = async (email: string, password: string): Promise<string | null> => {
    if (auth.app.options.apiKey !== 'demo-api-key') {
      try {
        const res = await signInWithEmailAndPassword(auth, email, password);
        const pastorUser: User = {
          id: res.user.uid,
          name: res.user.displayName || 'Pastor',
          email: res.user.email || email,
          role: 'Senior Pastor',
          denomination: 'Presbyterian',
          preferredTranslation: 'ESV',
        };
        setUser(pastorUser);
        return null;
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Unknown error';
        // Map Firebase error codes to user-friendly messages
        if (msg.includes('auth/user-not-found') || msg.includes('auth/invalid-credential')) {
          return 'No account found with this email address.';
        }
        if (msg.includes('auth/wrong-password') || msg.includes('auth/invalid-password')) {
          return 'Incorrect password. Please try again.';
        }
        if (msg.includes('auth/too-many-requests')) {
          return 'Too many failed attempts. Please try again later.';
        }
        if (msg.includes('auth/network-request-failed')) {
          return 'Network error. Please check your connection.';
        }
        return 'Login failed. Please try again.';
      }
    }

    // Demo mode: accept any credentials
    const demoUser: User = {
      id: 'u1',
      name: 'Pastor David Kim',
      email,
      role: 'Senior Pastor',
      denomination: 'Presbyterian',
      preferredTranslation: 'ESV',
    };
    setUser(demoUser);
    return null;
  };

  const signup = async (name: string, email: string, password: string): Promise<string | null> => {
    if (auth.app.options.apiKey !== 'demo-api-key') {
      try {
        const res = await createUserWithEmailAndPassword(auth, email, password);
        const newUser: User = {
          id: res.user.uid,
          name,
          email,
          role: 'Pastor',
          denomination: '',
          preferredTranslation: 'NIV',
        };
        await setDoc(doc(db, 'users', res.user.uid), cleanDoc(newUser));
        setUser(newUser);
        return null;
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Unknown error';
        if (msg.includes('auth/email-already-in-use')) {
          return 'An account with this email already exists.';
        }
        if (msg.includes('auth/weak-password')) {
          return 'Password is too weak. Use at least 6 characters.';
        }
        if (msg.includes('auth/invalid-email')) {
          return 'Please enter a valid email address.';
        }
        if (msg.includes('auth/network-request-failed')) {
          return 'Network error. Please check your connection.';
        }
        return 'Signup failed. Please try again.';
      }
    }

    // Demo mode: create local user
    // Clear stub data immediately on new user signup
    setEvents([]);
    setNotes([]);
    setMessages([]);
    setSeries([]);
    setContacts([]);
    setFollowUps([]);

    const newUser: User = {
      id: uid(),
      name,
      email,
      role: 'Pastor',
      denomination: '',
      preferredTranslation: 'NIV',
    };
    setUser(newUser);
    return null;
  };

  const logout = async () => {
    try {
      await signOut(auth);
    } catch {
      // Ignore
    }
    // Clear all user data from localStorage (fixes #5 and #6)
    const STORAGE_KEYS = [
      'shepherd_user', 'shepherd_events', 'shepherd_notes',
      'shepherd_messages', 'shepherd_series', 'shepherd_contacts',
      'shepherd_follow_ups',
      'shepherd_reading_plans',
    ];
    STORAGE_KEYS.forEach((k) => localStorage.removeItem(k));
    setUser(null);
    // Restore seed data for demo mode
    setEvents(SEED_EVENTS);
    setNotes(SEED_NOTES);
    setMessages(SEED_MESSAGES);
    setSeries(SEED_SERIES);
    setContacts(SEED_CONTACTS);
    setFollowUps([]);
  };

  const addEvent = (e: Omit<CalendarEvent, 'id'>) => {
    const newId = uid();
    const item = { ...e, id: newId };
    setEvents((prev) => [...prev, item]);
    if (user && auth.app.options.apiKey !== 'demo-api-key') {
      setDoc(doc(db, 'events', newId), cleanDoc({ ...item, userId: user.id })).catch((err) => {
        if (import.meta.env.DEV) console.error('Firestore addEvent error:', err instanceof Error ? err.message : 'Unknown error');
      });
    }
  };

  const updateEvent = (e: CalendarEvent) => {
    setEvents((prev) => prev.map((x) => (x.id === e.id ? e : x)));
    if (user && auth.app.options.apiKey !== 'demo-api-key') {
      setDoc(doc(db, 'events', e.id), cleanDoc({ ...e, userId: user.id }), { merge: true }).catch(
        (err) => {
          if (import.meta.env.DEV) console.error('Firestore updateEvent error:', err instanceof Error ? err.message : 'Unknown error');
        },
      );
    }
  };

  const deleteEvent = (id: string) => {
    setEvents((prev) => prev.filter((x) => x.id !== id));
    if (user && auth.app.options.apiKey !== 'demo-api-key') {
      deleteDoc(doc(db, 'events', id)).catch(() => { });
    }
  };

  const addNote = (n: Omit<Note, 'id' | 'createdAt' | 'updatedAt'>) => {
    const now = new Date().toISOString();
    const newId = uid();
    const item = { ...n, id: newId, createdAt: now, updatedAt: now };
    setNotes((prev) => [...prev, item]);
    if (user && auth.app.options.apiKey !== 'demo-api-key') {
      setDoc(doc(db, 'notes', newId), cleanDoc({ ...item, userId: user.id })).catch((err) => {
        if (import.meta.env.DEV) console.error('Firestore addNote error:', err instanceof Error ? err.message : 'Unknown error');
      });
    }
  };

  const updateNote = (n: Note) => {
    const updated = { ...n, updatedAt: new Date().toISOString() };
    setNotes((prev) => prev.map((x) => (x.id === n.id ? updated : x)));
    if (user && auth.app.options.apiKey !== 'demo-api-key') {
      setDoc(doc(db, 'notes', n.id), cleanDoc({ ...updated, userId: user.id }), { merge: true }).catch(
        (err) => {
          if (import.meta.env.DEV) console.error('Firestore updateNote error:', err instanceof Error ? err.message : 'Unknown error');
        },
      );
    }
  };

  const deleteNote = (id: string) => {
    setNotes((prev) => prev.filter((x) => x.id !== id));
    if (user && auth.app.options.apiKey !== 'demo-api-key') {
      deleteDoc(doc(db, 'notes', id)).catch(() => { });
    }
  };

  const addMessage = (m: Omit<Message, 'id'> & { id?: string }) => {
    const newId = m.id || uid();
    const { id: _, ...rest } = m;
    const item = { ...rest, id: newId };
    setMessages((prev) => [...prev, item]);
    if (user && auth.app.options.apiKey !== 'demo-api-key') {
      setDoc(doc(db, 'messages', newId), cleanDoc({ ...item, userId: user.id })).catch((err) => {
        if (import.meta.env.DEV) console.error('Firestore addMessage error:', err instanceof Error ? err.message : 'Unknown error');
      });
    }
  };

  const updateMessage = (m: Message) => {
    setMessages((prev) => prev.map((x) => (x.id === m.id ? m : x)));
    if (user && auth.app.options.apiKey !== 'demo-api-key') {
      setDoc(doc(db, 'messages', m.id), cleanDoc({ ...m, userId: user.id }), { merge: true }).catch(
        (err) => {
          if (import.meta.env.DEV) console.error('Firestore updateMessage error:', err instanceof Error ? err.message : 'Unknown error');
        },
      );
    }
  };

  const deleteMessage = (id: string) => {
    setMessages((prev) => prev.filter((x) => x.id !== id));
    if (user && auth.app.options.apiKey !== 'demo-api-key') {
      deleteDoc(doc(db, 'messages', id)).catch(() => { });
    }
  };

  const addContact = (c: Omit<Contact, 'id'>) => {
    const newId = uid();
    const item = { ...c, id: newId };
    setContacts((prev) => [...prev, item]);
    if (user && auth.app.options.apiKey !== 'demo-api-key') {
      setDoc(doc(db, 'contacts', newId), cleanDoc({ ...item, userId: user.id })).catch((err) => {
        if (import.meta.env.DEV) console.error('Firestore addContact error:', err instanceof Error ? err.message : 'Unknown error');
      });
    }
  };

  const updateContact = (c: Contact) => {
    setContacts((prev) => prev.map((x) => (x.id === c.id ? c : x)));
    if (user && auth.app.options.apiKey !== 'demo-api-key') {
      setDoc(doc(db, 'contacts', c.id), cleanDoc({ ...c, userId: user.id }), { merge: true }).catch(
        (err) => {
          if (import.meta.env.DEV) console.error('Firestore updateContact error:', err instanceof Error ? err.message : 'Unknown error');
        },
      );
    }
  };

  const deleteContact = (id: string) => {
    setContacts((prev) => prev.filter((x) => x.id !== id));
    if (user && auth.app.options.apiKey !== 'demo-api-key') {
      deleteDoc(doc(db, 'contacts', id)).catch(() => { });
    }
  };

  const addFollowUp = (followUp: Omit<FollowUp, 'id' | 'createdAt'>) => {
    const id = uid();
    const item: FollowUp = { ...followUp, id, createdAt: new Date().toISOString() };
    setFollowUps((prev) => [...prev, item]);
    if (user && auth.app.options.apiKey !== 'demo-api-key') {
      setDoc(doc(db, 'followUps', id), cleanDoc({ ...item, userId: user.id })).catch((err) => {
        if (import.meta.env.DEV) console.error('Firestore addFollowUp error:', err instanceof Error ? err.message : 'Unknown error');
      });
    }
  };

  const updateFollowUp = (followUp: FollowUp) => {
    setFollowUps((prev) => prev.map((item) => (item.id === followUp.id ? followUp : item)));
    if (user && auth.app.options.apiKey !== 'demo-api-key') {
      setDoc(
        doc(db, 'followUps', followUp.id),
        cleanDoc({ ...followUp, userId: user.id }),
      ).catch((err) => {
        if (import.meta.env.DEV) console.error('Firestore updateFollowUp error:', err instanceof Error ? err.message : 'Unknown error');
      });
    }
  };

  const deleteFollowUp = (id: string) => {
    setFollowUps((prev) => prev.filter((followUp) => followUp.id !== id));
    if (user && auth.app.options.apiKey !== 'demo-api-key') {
      deleteDoc(doc(db, 'followUps', id)).catch((err) => {
        if (import.meta.env.DEV) console.error('Firestore deleteFollowUp error:', err instanceof Error ? err.message : 'Unknown error');
      });
    }
  };

  const setFollowUpNotificationsEnabled = async (enabled: boolean): Promise<boolean> => {
    if (!enabled) {
      setFollowUpNotificationsEnabledState(false);
      return true;
    }
    if (typeof Notification === 'undefined') return false;
    const permission =
      Notification.permission === 'default'
        ? await Notification.requestPermission()
        : Notification.permission;
    if (permission !== 'granted') return false;
    setFollowUpNotificationsEnabledState(true);
    return true;
  };

  const setFontSize = (size: FontSize) => setFontSizeState(size);
  const setDarkMode = (on: boolean) => setDarkModeState(on);
  const setAutoDarkMode = (on: boolean) => setAutoDarkModeState(on);

  return (
    <Ctx.Provider
      value={{
        user,
        authLoading,
        events,
        notes,
        messages,
        series,
        contacts,
        followUps,
        followUpNotificationsEnabled,
        setFollowUpNotificationsEnabled,
        fontSize,
        setFontSize,
        darkMode,
        setDarkMode,
        autoDarkMode,
        setAutoDarkMode,
        login,
        signup,
        logout,
        addEvent,
        updateEvent,
        deleteEvent,
        addNote,
        updateNote,
        deleteNote,
        addMessage,
        updateMessage,
        deleteMessage,
        addContact,
        updateContact,
        deleteContact,
        addFollowUp,
        updateFollowUp,
        deleteFollowUp,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}
