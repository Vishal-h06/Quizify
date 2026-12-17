import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '../lib/firebase';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  PRESET_AVATARS,
  sanitizeImageUrl,
} from '../lib/constants';
import {
  getOrCreatePlayerId,
  getStoredPlayerName,
  setStoredPlayerName,
} from '../lib/playerIdentity';
import type { UserProfile, UserSettings } from '../types/game';

interface AuthContextValue {
  playerId: string;
  firebaseUser: User | null;
  profile: UserProfile | null;
  isGuest: boolean;
  guestName: string;
  guestAvatar: string;
  authReady: boolean;
  isAdmin: boolean;
  needsEmailVerification: boolean;
  loginWithGoogle: () => Promise<User>;
  loginWithEmail: (email: string, password: string) => Promise<User>;
  registerWithEmail: (username: string, email: string, password: string) => Promise<User>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  reloadAuthUser: () => Promise<boolean>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateUserProfile: (updates: { username?: string; avatarUrl?: string }) => Promise<void>;
  saveUserSettings: (settings: UserSettings) => Promise<void>;
  addFriendByCode: (code: string) => Promise<UserProfile>;
  removeFriendByUid: (friendUid: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function formatAuthErrorMessage(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  const message = err instanceof Error ? err.message : String(err);

  if (code === 'auth/unauthorized-domain' || message.includes('auth/unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return `Domain "${host}" is not authorized in Firebase Console yet. Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Google sign-in popup was closed before completing. Please try again.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Sign-in popup was blocked by your browser. Allow popups for this site and try again.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'This sign-in method is not enabled in Firebase Console → Authentication → Sign-in method.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Invalid email or password. Please check your credentials and try again.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (code === 'auth/weak-password') {
    return 'Password should be at least 6 characters long.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  return message || 'Authentication failed. Please try again.';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [guestId] = useState<string>(() => getOrCreatePlayerId());
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [guestName, setGuestName] = useState<string>(() => getStoredPlayerName());
  const [guestAvatar, setGuestAvatar] = useState<string>(PRESET_AVATARS[0].url);
  const [authReady, setAuthReady] = useState<boolean>(() => !isFirebaseConfigured);
  const pendingLoadsRef = useRef<Map<string, Promise<UserProfile | null>>>(new Map());

  const isBootstrapAdminUser = useCallback((user: User | null): boolean => {
    if (!user || !user.email || !user.emailVerified) return false;
    return user.email.trim().toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
  }, []);

  const syncUserProfile = useCallback(
    (user: User, preferredName?: string): Promise<UserProfile | null> => {
      if (!isFirebaseConfigured) return Promise.resolve(null);

      const inFlight = pendingLoadsRef.current.get(user.uid);
      if (inFlight && !preferredName) return inFlight;

      const task = (async (): Promise<UserProfile | null> => {
        const token = await user.getIdToken();
        const res = await fetch('/api/profile/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            preferredName: preferredName || user.displayName || undefined,
            preferredAvatar: user.photoURL || undefined,
          }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as { profile?: UserProfile };
        const loaded = data.profile || null;
        if (loaded?.username) {
          setStoredPlayerName(loaded.username);
        }
        return loaded;
      })().finally(() => {
        pendingLoadsRef.current.delete(user.uid);
      });

      pendingLoadsRef.current.set(user.uid, task);
      return task;
    },
    [],
  );

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthReady(true);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          const loaded = await syncUserProfile(user);
          setProfile(loaded);
          if (loaded) {
            setGuestName(loaded.username);
            setGuestAvatar(loaded.avatarUrl || PRESET_AVATARS[0].url);
          }
        } catch (err) {
          console.error('Failed initializing signed-in profile:', err);
          setProfile(null);
        }
      } else {
        setProfile(null);
      }
      setAuthReady(true);
    });

    return () => unsubscribe();
  }, [syncUserProfile]);

  const refreshProfile = useCallback(async () => {
    if (!isFirebaseConfigured || !auth?.currentUser) return;
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch('/api/profile', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { profile?: UserProfile };
      if (data.profile) {
        setProfile(data.profile);
        setGuestName(data.profile.username);
        setGuestAvatar(data.profile.avatarUrl || PRESET_AVATARS[0].url);
        setStoredPlayerName(data.profile.username);
      }
    } catch (err) {
      console.error('Failed refreshing player profile:', err);
    }
  }, []);

  const loginWithGoogle = useCallback(async (): Promise<User> => {
    if (!isFirebaseConfigured || !auth) {
      throw new Error('Firebase Authentication is not configured.');
    }
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const loaded = await syncUserProfile(cred.user);
      setProfile(loaded);
      return cred.user;
    } catch (err) {
      throw new Error(formatAuthErrorMessage(err));
    }
  }, [syncUserProfile]);

  const loginWithEmail = useCallback(
    async (email: string, password: string): Promise<User> => {
      if (!isFirebaseConfigured || !auth) {
        throw new Error('Firebase Authentication is not configured.');
      }
      try {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        const loaded = await syncUserProfile(cred.user);
        setProfile(loaded);
        return cred.user;
      } catch (err) {
        throw new Error(formatAuthErrorMessage(err));
      }
    },
    [syncUserProfile],
  );

  const registerWithEmail = useCallback(
    async (username: string, email: string, password: string): Promise<User> => {
      if (!isFirebaseConfigured || !auth) {
        throw new Error('Firebase Authentication is not configured.');
      }
      const cleanName = username.trim().slice(0, 40);
      if (cleanName.length < 2) {
        throw new Error('Username must be at least 2 characters.');
      }
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, {
          displayName: cleanName,
          photoURL: PRESET_AVATARS[0].url,
        });
        setStoredPlayerName(cleanName);
        if (!cred.user.emailVerified) {
          await sendEmailVerification(cred.user).catch(() => {});
        }
        const loaded = await syncUserProfile(cred.user, cleanName);
        setProfile(loaded);
        return cred.user;
      } catch (err) {
        throw new Error(formatAuthErrorMessage(err));
      }
    },
    [syncUserProfile],
  );

  const sendPasswordReset = useCallback(async (email: string): Promise<void> => {
    if (!isFirebaseConfigured || !auth) {
      throw new Error('Firebase Authentication is not configured.');
    }
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      throw new Error(formatAuthErrorMessage(err));
    }
  }, []);

  const resendVerification = useCallback(async (): Promise<void> => {
    if (!auth?.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
    } catch (err) {
      throw new Error(formatAuthErrorMessage(err));
    }
  }, []);

  const reloadAuthUser = useCallback(async (): Promise<boolean> => {
    if (!auth?.currentUser) return false;
    await reload(auth.currentUser);
    const updated = auth.currentUser;
    setFirebaseUser(updated);
    const loaded = await syncUserProfile(updated);
    setProfile(loaded);
    return Boolean(updated.emailVerified);
  }, [syncUserProfile]);

  const logout = useCallback(async (): Promise<void> => {
    if (!auth) return;
    await signOut(auth);
    setFirebaseUser(null);
    setProfile(null);
  }, []);

  const updateUserProfile = useCallback(
    async (updates: { username?: string; avatarUrl?: string }) => {
      const nextUsername = (updates.username ?? profile?.username ?? guestName ?? 'Trivia Player')
        .trim()
        .slice(0, 40);
      if (nextUsername.length < 2) {
        throw new Error('Username must be at least 2 characters.');
      }
      const rawAvatar = sanitizeImageUrl(updates.avatarUrl ?? profile?.avatarUrl ?? guestAvatar);
      const nextAvatar = (rawAvatar && rawAvatar.length <= 500 ? rawAvatar : '') || PRESET_AVATARS[0].url;

      setGuestName(nextUsername);
      setGuestAvatar(nextAvatar);
      setStoredPlayerName(nextUsername);

      if (!isFirebaseConfigured || !firebaseUser) return;

      const token = await firebaseUser.getIdToken();
      await updateProfile(firebaseUser, {
        displayName: nextUsername,
        photoURL: nextAvatar.startsWith('http') ? nextAvatar : firebaseUser.photoURL,
      }).catch(() => {});

      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ username: nextUsername, avatarUrl: nextAvatar }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Could not update profile.');
      }
      const data = (await res.json()) as { profile?: UserProfile };
      if (data.profile) setProfile(data.profile);
    },
    [firebaseUser, guestAvatar, guestName, profile],
  );

  const saveUserSettings = useCallback(
    async (settings: UserSettings) => {
      if (!isFirebaseConfigured || !firebaseUser) return;
      try {
        const token = await firebaseUser.getIdToken();
        const res = await fetch('/api/profile/settings', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ settings }),
        });
        if (res.ok) {
          const data = (await res.json()) as { profile?: UserProfile };
          if (data.profile) setProfile(data.profile);
        }
      } catch (err) {
        console.error('Failed saving settings:', err);
      }
    },
    [firebaseUser],
  );

  const addFriendByCode = useCallback(
    async (rawCode: string): Promise<UserProfile> => {
      if (!isFirebaseConfigured || !firebaseUser) {
        throw new Error('Sign in to add friends.');
      }
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/profile/friends', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ code: rawCode }),
      });
      const data = (await res.json()) as { friend?: UserProfile; friends?: string[]; error?: string };
      if (!res.ok || !data.friend) {
        throw new Error(data.error || 'Could not add friend.');
      }
      setProfile((prev) => (prev && data.friends ? { ...prev, friends: data.friends } : prev));
      return data.friend;
    },
    [firebaseUser],
  );

  const removeFriendByUid = useCallback(
    async (friendUid: string) => {
      if (!isFirebaseConfigured || !firebaseUser) return;
      const token = await firebaseUser.getIdToken();
      const res = await fetch(`/api/profile/friends/${encodeURIComponent(friendUid)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { friends?: string[] };
        setProfile((prev) => (prev && data.friends ? { ...prev, friends: data.friends } : prev));
      }
    },
    [firebaseUser],
  );

  const isGuest = !firebaseUser;
  const needsEmailVerification = false;
  const isAdmin = Boolean(
    firebaseUser && (profile?.role === 'admin' || isBootstrapAdminUser(firebaseUser)),
  );
  const playerId = firebaseUser?.uid || guestId;

  return (
    <AuthContext.Provider
      value={{
        playerId,
        firebaseUser,
        profile,
        isGuest,
        guestName,
        guestAvatar,
        authReady,
        isAdmin,
        needsEmailVerification,
        loginWithGoogle,
        loginWithEmail,
        registerWithEmail,
        sendPasswordReset,
        resendVerification,
        reloadAuthUser,
        logout,
        refreshProfile,
        updateUserProfile,
        saveUserSettings,
        addFriendByCode,
        removeFriendByUid,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
