import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAnalytics, isSupported, type Analytics } from 'firebase/analytics';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';

// User-provided Firebase configuration (Firebase Authentication & Analytics only)
const firebaseConfig = {
  apiKey: 'AIzaSyAYLhEOhPbHxyRYa1kR7UMrT81bAoTxj3I',
  authDomain: 'quizify-94416.firebaseapp.com',
  projectId: 'quizify-94416',
  storageBucket: 'quizify-94416.firebasestorage.app',
  messagingSenderId: '105951462605',
  appId: '1:105951462605:web:08ad31527946da86d29584',
  measurementId: 'G-ES27RJP319',
};

export const isFirebaseConfigured = Boolean(firebaseConfig.projectId && firebaseConfig.apiKey);
export const firebaseProjectId = firebaseConfig.projectId;

export const app: FirebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth: Auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export let analytics: Analytics | null = null;
if (typeof window !== 'undefined') {
  isSupported()
    .then((supported) => {
      if (supported) {
        analytics = getAnalytics(app);
      }
    })
    .catch(() => {
      analytics = null;
    });
}
