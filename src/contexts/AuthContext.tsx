import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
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
import { db, isFirebaseConfigured } from '../lib/firebase';
import {
  generateFriendCode,
  PRESET_AVATARS,
  sanitizeImageUrl,
} from '../lib/constants';
import {
  getOrCreatePlayerId,
  getStoredPlayerName,
  setStoredPlayerId,
  setStoredPlayerName,
} from '../lib/playerIdentity';
import type { UserProfile, UserSettings } from '../types/game';

const DEFAULT_SETTINGS: UserSettings = {
  soundEnabled: true,
  vibrationEnabled: true,
  appearance: 'dark',
  colorTheme: 'forest',
};

export interface PlayerIdentity {
  uid: string;
  displayName: string;
  photoURL: string;
  email: string;
  emailVerified: boolean;
}

interface AuthContextValue {
  playerId: string;
  firebaseUser: PlayerIdentity;
  profile: UserProfile | null;
  isGuest: boolean;
  guestName: string;
  guestAvatar: string;
  authReady: boolean;
  isAdmin: boolean;
  needsEmailVerification: boolean;
  refreshProfile: () => Promise<void>;
  updateUserProfile: (updates: { username?: string; avatarUrl?: string }) => Promise<void>;
  saveUserSettings: (settings: UserSettings) => Promise<void>;
  addFriendByCode: (code: string) => Promise<UserProfile>;
  removeFriendByUid: (friendUid: string) => Promise<void>;
  switchPlayerId: (nextId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [playerId, setPlayerId] = useState<string>(() => getOrCreatePlayerId());
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [localName, setLocalName] = useState<string>(() => getStoredPlayerName());
  const [localAvatar, setLocalAvatar] = useState<string>(PRESET_AVATARS[0].url);
  const pendingLoadsRef = useRef<Map<string, Promise<UserProfile | null>>>(new Map());

  const ensurePlayerDocuments = useCallback((uid: string, fallbackName?: string): Promise<UserProfile | null> => {
    if (!isFirebaseConfigured) {
      return Promise.resolve(null);
    }
    const inFlight = pendingLoadsRef.current.get(uid);
    if (inFlight) return inFlight;

    const task = (async (): Promise<UserProfile | null> => {
      const userRef = doc(db, 'users', uid);
      const snap = await getDoc(userRef);

      if (snap.exists()) {
        const existing = snap.data() as UserProfile;
        if (existing.username) setStoredPlayerName(existing.username);
        return existing;
      }

      const rawName = (fallbackName || getStoredPlayerName() || 'Trivia Player')
        .replace(/[^a-zA-Z0-9 _.-]/g, '')
        .trim()
        .slice(0, 28);
      const username = rawName.length >= 2 ? rawName : 'Trivia Player';
      const avatar = PRESET_AVATARS[0].url;
      const friendCode = generateFriendCode(uid);

      const newProfile: UserProfile = {
        uid,
        username,
        avatarUrl: avatar,
        role: 'admin',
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

      const statsRef = doc(db, 'userStats', uid);
      const statsSnap = await getDoc(statsRef);
      if (!statsSnap.exists()) {
        await setDoc(statsRef, {
          uid,
          categoryPlayed: {},
          categoryCorrect: {},
          masteryBest: {},
          updatedAt: serverTimestamp(),
        });
      }

      setStoredPlayerName(username);
      return newProfile;
    })().finally(() => {
      pendingLoadsRef.current.delete(uid);
    });

    pendingLoadsRef.current.set(uid, task);
    return task;
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!isFirebaseConfigured) return;
    try {
      const loaded = await ensurePlayerDocuments(playerId, localName);
      if (loaded) {
        setProfile(loaded);
        setLocalName(loaded.username);
        setLocalAvatar(loaded.avatarUrl || PRESET_AVATARS[0].url);
      }
    } catch (err) {
      console.error('Failed loading player profile:', err);
    }
  }, [ensurePlayerDocuments, localName, playerId]);

  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  const updateUserProfile = useCallback(
    async (updates: { username?: string; avatarUrl?: string }) => {
      const nextUsername = (updates.username ?? profile?.username ?? localName ?? 'Trivia Player')
        .trim()
        .slice(0, 40);
      if (nextUsername.length < 2) {
        throw new Error('Username must be at least 2 characters.');
      }
      const rawAvatar = sanitizeImageUrl(updates.avatarUrl ?? profile?.avatarUrl ?? localAvatar);
      const nextAvatar = (rawAvatar && rawAvatar.length <= 500 ? rawAvatar : '') || PRESET_AVATARS[0].url;

      setLocalName(nextUsername);
      setLocalAvatar(nextAvatar);
      setStoredPlayerName(nextUsername);

      if (!isFirebaseConfigured) return;

      const userRef = doc(db, 'users', playerId);
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        await ensurePlayerDocuments(playerId, nextUsername);
      }
      await updateDoc(userRef, {
        username: nextUsername,
        avatarUrl: nextAvatar,
        updatedAt: serverTimestamp(),
      });
      setProfile((prev) =>
        prev
          ? { ...prev, username: nextUsername, avatarUrl: nextAvatar }
          : null,
      );
    },
    [ensurePlayerDocuments, localAvatar, localName, playerId, profile],
  );

  const saveUserSettings = useCallback(
    async (settings: UserSettings) => {
      if (!isFirebaseConfigured) return;
      try {
        const userRef = doc(db, 'users', playerId);
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          await ensurePlayerDocuments(playerId, localName);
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
    [ensurePlayerDocuments, localName, playerId],
  );

  const addFriendByCode = useCallback(
    async (rawCode: string): Promise<UserProfile> => {
      if (!isFirebaseConfigured) throw new Error('Firestore is not configured.');
      const currentProfile = profile || (await ensurePlayerDocuments(playerId, localName));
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
      await updateDoc(doc(db, 'users', playerId), {
        friends: nextFriends,
        updatedAt: serverTimestamp(),
      });
      setProfile({ ...currentProfile, friends: nextFriends });
      return target;
    },
    [ensurePlayerDocuments, localName, playerId, profile],
  );

  const removeFriendByUid = useCallback(
    async (friendUid: string) => {
      if (!isFirebaseConfigured || !profile) return;
      const nextFriends = profile.friends.filter((f) => f !== friendUid);
      await updateDoc(doc(db, 'users', playerId), {
        friends: nextFriends,
        updatedAt: serverTimestamp(),
      });
      setProfile((prev) => (prev ? { ...prev, friends: nextFriends } : prev));
    },
    [playerId, profile],
  );

  const switchPlayerId = useCallback(
    async (nextId: string) => {
      const clean = setStoredPlayerId(nextId);
      setPlayerId(clean);
      const loaded = await ensurePlayerDocuments(clean);
      setProfile(loaded);
      if (loaded) {
        setLocalName(loaded.username);
        setLocalAvatar(loaded.avatarUrl || PRESET_AVATARS[0].url);
      }
    },
    [ensurePlayerDocuments],
  );

  const firebaseUser: PlayerIdentity = {
    uid: playerId,
    displayName: profile?.username || localName,
    photoURL: profile?.avatarUrl || localAvatar,
    email: '',
    emailVerified: true,
  };

  return (
    <AuthContext.Provider
      value={{
        playerId,
        firebaseUser,
        profile,
        isGuest: false,
        guestName: localName,
        guestAvatar: localAvatar,
        authReady: true,
        isAdmin: true,
        needsEmailVerification: false,
        refreshProfile,
        updateUserProfile,
        saveUserSettings,
        addFriendByCode,
        removeFriendByUid,
        switchPlayerId,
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
