import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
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
import type { UserProfile, UserSettings } from '../types/game';

const DEFAULT_SETTINGS: UserSettings = {
  soundEnabled: true,
  vibrationEnabled: true,
  appearance: 'dark',
  colorTheme: 'forest',
};

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  isGuest: boolean;
  guestName: string;
  guestAvatar: string;
  authReady: boolean;
  isAdmin: boolean;
  needsEmailVerification: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (username: string, email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  changeUserPassword: (newPassword: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  refreshVerification: () => Promise<boolean>;
  enterGuestMode: (nickname?: string) => void;
  exitGuestMode: () => void;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateUserProfile: (updates: { username?: string; avatarUrl?: string }) => Promise<void>;
  saveUserSettings: (settings: UserSettings) => Promise<void>;
  addFriendByCode: (code: string) => Promise<UserProfile>;
  removeFriendByUid: (friendUid: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured);
  const [isGuest, setIsGuest] = useState<boolean>(true);
  const [guestName, setGuestName] = useState<string>(() => {
    try {
      return sessionStorage.getItem('qm_guest_name') || 'Guest Explorer';
    } catch {
      return 'Guest Explorer';
    }
  });
  const [guestAvatar, setGuestAvatar] = useState<string>(PRESET_AVATARS[0].url);

  const pendingProfileLoadsRef = useRef<Map<string, Promise<UserProfile | null>>>(new Map());

  const ensureUserDocuments = useCallback((user: User): Promise<UserProfile | null> => {
    if (!isFirebaseConfigured || !user.emailVerified) {
      return Promise.resolve(null);
    }
    const uid = user.uid;
    const existingPromise = pendingProfileLoadsRef.current.get(uid);
    if (existingPromise) {
      return existingPromise;
    }

    const task = (async (): Promise<UserProfile | null> => {
      const isBootstrap = (user.email || '').toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
      const userRef = doc(db, 'users', uid);
      const snap = await getDoc(userRef);

      if (snap.exists()) {
        const existing = snap.data() as UserProfile;
        if (isBootstrap) {
          const adminRef = doc(db, 'admins', uid);
          const adminSnap = await getDoc(adminRef);
          if (!adminSnap.exists()) {
            await setDoc(adminRef, {
              uid,
              email: (user.email || BOOTSTRAP_ADMIN_EMAIL).slice(0, 160),
              grantedAt: serverTimestamp(),
              grantedBy: 'bootstrap',
            });
          }
          if (existing.role !== 'admin') {
            await updateDoc(userRef, { role: 'admin', updatedAt: serverTimestamp() });
            return { ...existing, role: 'admin' };
          }
        }
        return existing;
      }

      const baseName =
        (user.displayName || (user.email ? user.email.split('@')[0] : 'Player'))
          .replace(/[^a-zA-Z0-9 _.-]/g, '')
          .trim()
          .slice(0, 28) || 'Trivia Player';
      const rawAvatar = sanitizeImageUrl(user.photoURL || '');
      const avatar = (rawAvatar && rawAvatar.length <= 500 ? rawAvatar : '') || PRESET_AVATARS[0].url;
      const friendCode = generateFriendCode(uid);

      const newProfile: UserProfile = {
        uid,
        username: baseName.length >= 2 ? baseName : `${baseName}01`,
        avatarUrl: avatar,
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
        ...newProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'userPrivate', uid), {
        uid,
        email: (user.email || '').slice(0, 160),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'userStats', uid), {
        uid,
        categoryPlayed: {},
        categoryCorrect: {},
        masteryBest: {},
        updatedAt: serverTimestamp(),
      });

      if (isBootstrap) {
        await setDoc(doc(db, 'admins', uid), {
          uid,
          email: (user.email || BOOTSTRAP_ADMIN_EMAIL).slice(0, 160),
          grantedAt: serverTimestamp(),
          grantedBy: 'bootstrap',
        });
      }

      return newProfile;
    })().finally(() => {
      pendingProfileLoadsRef.current.delete(uid);
    });

    pendingProfileLoadsRef.current.set(uid, task);
    return task;
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!isFirebaseConfigured || !auth?.currentUser) return;
    const loaded = await ensureUserDocuments(auth.currentUser);
    if (loaded) setProfile(loaded);
  }, [ensureUserDocuments]);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthReady(true);
      return;
    }
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        setIsGuest(false);
        try {
          sessionStorage.removeItem('qm_guest_mode');
        } catch {
          // ignore
        }
        try {
          const loaded = await ensureUserDocuments(user);
          setProfile(loaded);
        } catch (err) {
          console.error('Failed loading user profile:', err);
          setProfile(null);
        }
      } else {
        setProfile(null);
        setIsGuest(true);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [ensureUserDocuments]);

  const signInWithGoogle = useCallback(async () => {
    if (!isFirebaseConfigured) throw new Error('Firebase is not configured.');
    const cred = await signInWithPopup(auth, googleProvider);
    const loaded = await ensureUserDocuments(cred.user);
    setProfile(loaded);
    setIsGuest(false);
  }, [ensureUserDocuments]);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      if (!isFirebaseConfigured) throw new Error('Firebase is not configured.');
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      if (cred.user.emailVerified) {
        const loaded = await ensureUserDocuments(cred.user);
        setProfile(loaded);
      }
      setIsGuest(false);
    },
    [ensureUserDocuments],
  );

  const registerWithEmail = useCallback(async (username: string, email: string, password: string) => {
    if (!isFirebaseConfigured) throw new Error('Firebase is not configured.');
    const cleanName = username.trim().slice(0, 32);
    if (cleanName.length < 2) throw new Error('Username must be at least 2 characters.');
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateProfile(cred.user, { displayName: cleanName, photoURL: PRESET_AVATARS[0].url });
    await sendEmailVerification(cred.user);
    setIsGuest(false);
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    if (!isFirebaseConfigured) throw new Error('Firebase is not configured.');
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const changeUserPassword = useCallback(async (newPassword: string) => {
    if (!auth?.currentUser) throw new Error('Please sign in first.');
    if (newPassword.length < 6) throw new Error('New password must be at least 6 characters.');
    await updatePassword(auth.currentUser, newPassword);
  }, []);

  const resendVerification = useCallback(async () => {
    if (!auth?.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  }, []);

  const refreshVerification = useCallback(async (): Promise<boolean> => {
    if (!auth?.currentUser) return false;
    await auth.currentUser.reload();
    const fresh = auth.currentUser;
    setFirebaseUser(fresh ? ({ ...fresh } as User) : null);
    if (fresh?.emailVerified) {
      const loaded = await ensureUserDocuments(fresh);
      setProfile(loaded);
      return true;
    }
    return false;
  }, [ensureUserDocuments]);

  const enterGuestMode = useCallback((nickname?: string) => {
    const clean = (nickname || 'Guest Explorer').trim().slice(0, 28) || 'Guest Explorer';
    setGuestName(clean);
    setGuestAvatar(PRESET_AVATARS[Math.floor(Math.random() * PRESET_AVATARS.length)].url);
    setIsGuest(true);
    try {
      sessionStorage.setItem('qm_guest_mode', '1');
      sessionStorage.setItem('qm_guest_name', clean);
    } catch {
      // ignore
    }
  }, []);

  const exitGuestMode = useCallback(() => {
    setIsGuest(false);
    try {
      sessionStorage.removeItem('qm_guest_mode');
    } catch {
      // ignore
    }
  }, []);

  const logout = useCallback(async () => {
    exitGuestMode();
    if (isFirebaseConfigured && auth?.currentUser) {
      await signOut(auth);
    }
    setProfile(null);
  }, [exitGuestMode]);

  const updateUserProfile = useCallback(
    async (updates: { username?: string; avatarUrl?: string }) => {
      if (isGuest || !firebaseUser) {
        if (updates.username) {
          setGuestName(updates.username.trim().slice(0, 28));
          try {
            sessionStorage.setItem('qm_guest_name', updates.username.trim().slice(0, 28));
          } catch {
            // ignore
          }
        }
        if (updates.avatarUrl) setGuestAvatar(sanitizeImageUrl(updates.avatarUrl) || PRESET_AVATARS[0].url);
        return;
      }
      const nextUsername = (updates.username ?? profile?.username ?? 'Player').trim().slice(0, 40);
      if (nextUsername.length < 2) throw new Error('Username must be at least 2 characters.');
      const nextAvatar = sanitizeImageUrl(updates.avatarUrl ?? profile?.avatarUrl ?? '') || PRESET_AVATARS[0].url;

      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        username: nextUsername,
        avatarUrl: nextAvatar,
        updatedAt: serverTimestamp(),
      });
      await updateProfile(firebaseUser, { displayName: nextUsername, photoURL: nextAvatar }).catch(() => {});
      setProfile((prev) => (prev ? { ...prev, username: nextUsername, avatarUrl: nextAvatar } : prev));
    },
    [firebaseUser, isGuest, profile],
  );

  const saveUserSettings = useCallback(
    async (settings: UserSettings) => {
      if (!firebaseUser || !firebaseUser.emailVerified || !profile) return;
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        settings,
        updatedAt: serverTimestamp(),
      });
      setProfile((prev) => (prev ? { ...prev, settings } : prev));
    },
    [firebaseUser, profile],
  );

  const addFriendByCode = useCallback(
    async (rawCode: string): Promise<UserProfile> => {
      if (!firebaseUser || !profile) throw new Error('Sign in to add friends.');
      const code = rawCode.trim().toUpperCase();
      if (!code || code === profile.friendCode) {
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
      if (profile.friends.includes(target.uid)) {
        throw new Error(`${target.username} is already on your friends list.`);
      }
      const nextFriends = [...profile.friends, target.uid].slice(0, 50);
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        friends: nextFriends,
        updatedAt: serverTimestamp(),
      });
      setProfile((prev) => (prev ? { ...prev, friends: nextFriends } : prev));
      return target;
    },
    [firebaseUser, profile],
  );

  const removeFriendByUid = useCallback(
    async (friendUid: string) => {
      if (!firebaseUser || !profile) return;
      const nextFriends = profile.friends.filter((f) => f !== friendUid);
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        friends: nextFriends,
        updatedAt: serverTimestamp(),
      });
      setProfile((prev) => (prev ? { ...prev, friends: nextFriends } : prev));
    },
    [firebaseUser, profile],
  );

  const needsEmailVerification = Boolean(firebaseUser && !firebaseUser.emailVerified);
  const isAdmin = Boolean(
    firebaseUser?.emailVerified &&
      (profile?.role === 'admin' ||
        (firebaseUser.email || '').toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()),
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        isGuest,
        guestName,
        guestAvatar,
        authReady,
        isAdmin,
        needsEmailVerification,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        sendPasswordReset,
        changeUserPassword,
        resendVerification,
        refreshVerification,
        enterGuestMode,
        exitGuestMode,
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
