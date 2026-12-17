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
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, isFirebaseConfigured } from '../lib/firebase';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  generateFriendCode,
  PRESET_AVATARS,
  sanitizeImageUrl,
} from '../lib/constants';
import {
  getOrCreatePlayerId,
  getStoredPlayerName,
  setStoredPlayerName,
} from '../lib/playerIdentity';
import type { UserProfile, UserSettings } from '../types/game';

const DEFAULT_SETTINGS: UserSettings = {
  soundEnabled: true,
  vibrationEnabled: true,
  appearance: 'dark',
  colorTheme: 'forest',
};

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

  const ensureUserDocuments = useCallback(
    (user: User, preferredName?: string): Promise<UserProfile | null> => {
      if (!isFirebaseConfigured || !user.emailVerified) {
        return Promise.resolve(null);
      }

      const inFlight = pendingLoadsRef.current.get(user.uid);
      if (inFlight) return inFlight;

      const task = (async (): Promise<UserProfile | null> => {
        const isBootstrap = isBootstrapAdminUser(user);
        const userRef = doc(db, 'users', user.uid);
        const snap = await getDoc(userRef);

        let loadedProfile: UserProfile;

        if (snap.exists()) {
          loadedProfile = snap.data() as UserProfile;
          if (loadedProfile.username) setStoredPlayerName(loadedProfile.username);
        } else {
          const rawName = (
            preferredName ||
            user.displayName ||
            user.email?.split('@')[0] ||
            'Trivia Player'
          )
            .replace(/[^a-zA-Z0-9 _.-]/g, '')
            .trim()
            .slice(0, 28);
          const username = rawName.length >= 2 ? rawName : 'Trivia Player';
          const photo = sanitizeImageUrl(user.photoURL || '') || PRESET_AVATARS[0].url;
          const friendCode = generateFriendCode(user.uid);

          loadedProfile = {
            uid: user.uid,
            username,
            avatarUrl: photo.slice(0, 500),
            role: isBootstrap ? 'admin' : 'player',
            level: 1,
            xp: 0,
            totalPoints: 0,
            gamesPlayed: 0,
            questionsAnswered: 0,
            correctAnswers: 0,
            currentStreak: 0,
            bestStreak: 0,
            streakFreezes: 1,
            lastPlayedDate: '',
            friendCode,
            friends: [],
            unlockedBadges: [],
            settings: DEFAULT_SETTINGS,
            isPublicProfile: true,
          };

          await setDoc(userRef, {
            ...loadedProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setStoredPlayerName(username);
        }

        // Sync isolated PII email record in userPrivate/{uid}
        const privRef = doc(db, 'userPrivate', user.uid);
        const privSnap = await getDoc(privRef);
        if (!privSnap.exists()) {
          await setDoc(privRef, {
            uid: user.uid,
            email: (user.email || '').slice(0, 160),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        // Ensure userStats/{uid} exists
        const statsRef = doc(db, 'userStats', user.uid);
        const statsSnap = await getDoc(statsRef);
        if (!statsSnap.exists()) {
          await setDoc(statsRef, {
            uid: user.uid,
            categoryPlayed: {},
            categoryCorrect: {},
            masteryBest: {},
            updatedAt: serverTimestamp(),
          });
        }

        // Bootstrap admin record for BOOTSTRAP_ADMIN_EMAIL
        if (isBootstrap) {
          const adminRef = doc(db, 'admins', user.uid);
          const adminSnap = await getDoc(adminRef);
          if (!adminSnap.exists()) {
            await setDoc(adminRef, {
              uid: user.uid,
              email: (user.email || '').slice(0, 160),
              grantedAt: serverTimestamp(),
              grantedBy: 'bootstrap',
            });
          }
          if (loadedProfile.role !== 'admin') {
            loadedProfile = { ...loadedProfile, role: 'admin' };
          }
        }

        return loadedProfile;
      })().finally(() => {
        pendingLoadsRef.current.delete(user.uid);
      });

      pendingLoadsRef.current.set(user.uid, task);
      return task;
    },
    [isBootstrapAdminUser],
  );

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthReady(true);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user && user.emailVerified) {
        try {
          const loaded = await ensureUserDocuments(user);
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
  }, [ensureUserDocuments]);

  const refreshProfile = useCallback(async () => {
    if (!isFirebaseConfigured || !auth?.currentUser || !auth.currentUser.emailVerified) return;
    try {
      const snap = await getDoc(doc(db, 'users', auth.currentUser.uid));
      if (snap.exists()) {
        const data = snap.data() as UserProfile;
        setProfile(data);
        setGuestName(data.username);
        setGuestAvatar(data.avatarUrl || PRESET_AVATARS[0].url);
        setStoredPlayerName(data.username);
      } else {
        const created = await ensureUserDocuments(auth.currentUser);
        setProfile(created);
      }
    } catch (err) {
      console.error('Failed refreshing player profile:', err);
    }
  }, [ensureUserDocuments]);

  const loginWithGoogle = useCallback(async (): Promise<User> => {
    if (!isFirebaseConfigured || !auth) {
      throw new Error('Firebase Authentication is not configured.');
    }
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user.emailVerified) {
        const loaded = await ensureUserDocuments(cred.user);
        setProfile(loaded);
      }
      return cred.user;
    } catch (err) {
      throw new Error(formatAuthErrorMessage(err));
    }
  }, [ensureUserDocuments]);

  const loginWithEmail = useCallback(
    async (email: string, password: string): Promise<User> => {
      if (!isFirebaseConfigured || !auth) {
        throw new Error('Firebase Authentication is not configured.');
      }
      try {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        if (cred.user.emailVerified) {
          const loaded = await ensureUserDocuments(cred.user);
          setProfile(loaded);
        }
        return cred.user;
      } catch (err) {
        throw new Error(formatAuthErrorMessage(err));
      }
    },
    [ensureUserDocuments],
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
        } else {
          const loaded = await ensureUserDocuments(cred.user, cleanName);
          setProfile(loaded);
        }
        return cred.user;
      } catch (err) {
        throw new Error(formatAuthErrorMessage(err));
      }
    },
    [ensureUserDocuments],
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
    if (updated.emailVerified) {
      const loaded = await ensureUserDocuments(updated);
      setProfile(loaded);
      return true;
    }
    return false;
  }, [ensureUserDocuments]);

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

      if (!isFirebaseConfigured || !firebaseUser || !firebaseUser.emailVerified) return;

      const userRef = doc(db, 'users', firebaseUser.uid);
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        await ensureUserDocuments(firebaseUser, nextUsername);
      }
      await updateDoc(userRef, {
        username: nextUsername,
        avatarUrl: nextAvatar,
        updatedAt: serverTimestamp(),
      });
      setProfile((prev) =>
        prev ? { ...prev, username: nextUsername, avatarUrl: nextAvatar } : null,
      );
    },
    [ensureUserDocuments, firebaseUser, guestAvatar, guestName, profile],
  );

  const saveUserSettings = useCallback(
    async (settings: UserSettings) => {
      if (!isFirebaseConfigured || !firebaseUser || !firebaseUser.emailVerified) return;
      try {
        const userRef = doc(db, 'users', firebaseUser.uid);
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          await ensureUserDocuments(firebaseUser);
        }
        await updateDoc(userRef, {
          settings,
          updatedAt: serverTimestamp(),
        });
        setProfile((prev) => (prev ? { ...prev, settings } : prev));
      } catch (err) {
        console.error('Failed saving settings to Firestore:', err);
      }
    },
    [ensureUserDocuments, firebaseUser],
  );

  const addFriendByCode = useCallback(
    async (rawCode: string): Promise<UserProfile> => {
      if (!isFirebaseConfigured || !firebaseUser || !firebaseUser.emailVerified) {
        throw new Error('Sign in with a verified account to add friends.');
      }
      const currentProfile = profile || (await ensureUserDocuments(firebaseUser));
      if (!currentProfile) throw new Error('Could not load your profile.');

      const code = rawCode.trim().toUpperCase();
      if (!code || code === currentProfile.friendCode) {
        throw new Error('Enter a friend’s unique QuizMaster code.');
      }
      const q = query(
        collection(db, 'users'),
        where('isPublicProfile', '==', true),
        where('friendCode', '==', code),
        limit(1),
      );
      const snap = await getDocs(q);
      if (snap.empty) {
        throw new Error(`No player found with code "${code}".`);
      }
      const target = snap.docs[0].data() as UserProfile;
      if (currentProfile.friends.includes(target.uid)) {
        throw new Error(`${target.username} is already on your friends list.`);
      }
      const nextFriends = [...currentProfile.friends, target.uid].slice(0, 50);
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        friends: nextFriends,
        updatedAt: serverTimestamp(),
      });
      setProfile({ ...currentProfile, friends: nextFriends });
      return target;
    },
    [ensureUserDocuments, firebaseUser, profile],
  );

  const removeFriendByUid = useCallback(
    async (friendUid: string) => {
      if (!isFirebaseConfigured || !firebaseUser || !profile) return;
      const nextFriends = profile.friends.filter((f) => f !== friendUid);
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        friends: nextFriends,
        updatedAt: serverTimestamp(),
      });
      setProfile((prev) => (prev ? { ...prev, friends: nextFriends } : prev));
    },
    [firebaseUser, profile],
  );

  const isGuest = !firebaseUser;
  const needsEmailVerification = Boolean(firebaseUser && !firebaseUser.emailVerified);
  const isAdmin = Boolean(
    firebaseUser?.emailVerified &&
      (profile?.role === 'admin' || isBootstrapAdminUser(firebaseUser)),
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
