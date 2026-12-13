import React, { createContext, useContext, useEffect, useState } from 'react';
import { 
  User, 
  onAuthStateChanged, 
  signInWithPopup, 
  GoogleAuthProvider, 
  signOut,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile
} from 'firebase/auth';
import { doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../firebase';

export const ADMIN_EMAILS = [
  'kusprince.raj@gmail.com',
  'pkskkumar900@gmail.com'
];

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return ADMIN_EMAILS.includes(email.toLowerCase().trim());
}

export interface LensDropUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  role?: string;
  isLocalSession?: boolean;
  providerData?: Array<{ providerId: string }>;
}

interface AuthContextType {
  user: User | LensDropUser | null;
  loading: boolean;
  isAdmin: boolean;
  isFirebaseAuthenticated: boolean;
  loginWithGoogle: () => Promise<any>;
  loginWithEmail: (email: string, pass: string) => Promise<{ user: User; isAdmin: boolean }>;
  signupWithEmail: (email: string, pass: string, fullName?: string) => Promise<{ user: User; isAdmin: boolean }>;
  resetPassword: (email: string) => Promise<void>;
  loginWithDemo: (email?: string, role?: string, displayName?: string) => Promise<LensDropUser>;
  logout: () => Promise<void>;
  login: () => Promise<void>; // Keep for backward compatibility
}

const AuthContext = createContext<AuthContextType | null>(null);

function readSavedDemoSession(): LensDropUser | null {
  try {
    const savedSession = localStorage.getItem('lensdrop_session_token');
    if (savedSession) {
      const parsed = JSON.parse(savedSession);
      if (parsed?.email && parsed?.isLocalSession) {
        const emailLower = parsed.email.toLowerCase().trim();
        const adminStatus = parsed.role === 'admin' || isAdminEmail(emailLower);
        return {
          uid: parsed.uid || `user_${emailLower.replace(/[^a-zA-Z0-9]/g, '_')}`,
          email: parsed.email,
          displayName: parsed.displayName || (emailLower === 'kusprince.raj@gmail.com' ? 'Prince Raj' : parsed.email.split('@')[0]),
          photoURL: parsed.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(parsed.displayName || parsed.email)}&background=6366f1&color=fff&bold=true`,
          role: adminStatus ? 'admin' : 'user',
          isLocalSession: true,
          providerData: []
        };
      }
    }
  } catch {
    // ignore corrupted local session
  }
  return null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | LensDropUser | null>(() => readSavedDemoSession());
  const [loading, setLoading] = useState(true);
  const [isFirebaseAuthenticated, setIsFirebaseAuthenticated] = useState(false);
  const [isAdmin, setIsAdmin] = useState<boolean>(() => {
    const saved = readSavedDemoSession();
    return saved ? (saved.role === 'admin' || isAdminEmail(saved.email)) : false;
  });

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        setIsFirebaseAuthenticated(true);
        // Clear any local demo session when a real Firebase session is active
        localStorage.removeItem('lensdrop_session_token');

        let adminStatus = isAdminEmail(currentUser.email);
        setUser(currentUser);
        setIsAdmin(adminStatus);

        // Save/sync user to Firestore (safe fail)
        try {
          const userRef = doc(db, 'users', currentUser.uid);
          const userSnap = await getDoc(userRef);

          if (!userSnap.exists()) {
            await setDoc(userRef, {
              uid: currentUser.uid,
              email: currentUser.email,
              displayName: currentUser.displayName || '',
              photoURL: currentUser.photoURL || '',
              status: 'Active',
              createdAt: serverTimestamp(),
              role: adminStatus ? 'admin' : 'user'
            });
          } else {
            const existingRole = userSnap.data()?.role;
            if (existingRole === 'admin') {
              adminStatus = true;
              setIsAdmin(true);
            } else if (adminStatus && existingRole !== 'admin') {
              await setDoc(userRef, { role: 'admin' }, { merge: true });
            }
          }
        } catch (error) {
          console.warn("Notice: Firestore user sync skipped or offline:", error);
        }
      } else {
        setIsFirebaseAuthenticated(false);
        const demoSession = readSavedDemoSession();
        if (demoSession) {
          setUser(demoSession);
          setIsAdmin(demoSession.role === 'admin' || isAdminEmail(demoSession.email));
        } else {
          setUser(null);
          setIsAdmin(false);
        }
      }

      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const loginWithGoogle = async () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      const result = await signInWithPopup(auth, provider);
      const adminStatus = isAdminEmail(result.user.email);
      localStorage.removeItem('lensdrop_session_token');
      setIsFirebaseAuthenticated(true);
      setUser(result.user);
      setIsAdmin(adminStatus);
      return result;
    } catch (error: any) {
      if (error?.code === 'auth/unauthorized-domain' || error?.message?.includes('unauthorized-domain')) {
        console.warn('Firebase Google Auth Notice: The current domain is not yet authorized in Firebase Console settings. Please add it to Firebase Console > Authentication > Settings > Authorized domains, or use Email/Password or Demo Admin login.');
      } else {
        console.error('Error signing in with Google:', error);
      }
      throw error;
    }
  };

  const loginWithDemo = async (
    email = 'kusprince.raj@gmail.com', 
    role = 'admin', 
    displayName = 'Prince Raj'
  ): Promise<LensDropUser> => {
    const emailLower = email.toLowerCase().trim();
    const adminStatus = role === 'admin' || isAdminEmail(emailLower);
    const demoUser: LensDropUser = {
      uid: `user_${emailLower.replace(/[^a-zA-Z0-9]/g, '_')}`,
      email: emailLower,
      displayName: displayName || (emailLower === 'kusprince.raj@gmail.com' ? 'Prince Raj' : emailLower.split('@')[0]),
      photoURL: `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName || emailLower)}&background=6366f1&color=fff&bold=true`,
      role: adminStatus ? 'admin' : 'user',
      isLocalSession: true,
      providerData: []
    };

    localStorage.setItem('lensdrop_session_token', JSON.stringify(demoUser));
    setIsFirebaseAuthenticated(false);
    setUser(demoUser);
    setIsAdmin(adminStatus);

    return demoUser;
  };

  const loginWithEmail = async (email: string, pass: string) => {
    try {
      const result = await signInWithEmailAndPassword(auth, email.trim(), pass);
      const adminStatus = isAdminEmail(result.user.email);
      localStorage.removeItem('lensdrop_session_token');
      setIsFirebaseAuthenticated(true);
      setUser(result.user);
      setIsAdmin(adminStatus);
      return { user: result.user, isAdmin: adminStatus };
    } catch (error) {
      console.error('Error signing in with Email:', error);
      throw error;
    }
  };

  const signupWithEmail = async (email: string, pass: string, fullName?: string) => {
    try {
      const result = await createUserWithEmailAndPassword(auth, email.trim(), pass);
      if (fullName && fullName.trim()) {
        try {
          await updateProfile(result.user, {
            displayName: fullName.trim()
          });
        } catch (profileErr) {
          console.warn('Could not set displayName on auth user:', profileErr);
        }
      }
      const adminStatus = isAdminEmail(result.user.email);
      localStorage.removeItem('lensdrop_session_token');
      setIsFirebaseAuthenticated(true);
      setUser(result.user);
      setIsAdmin(adminStatus);
      return { user: result.user, isAdmin: adminStatus };
    } catch (error) {
      console.error('Error signing up with Email:', error);
      throw error;
    }
  };

  const resetPassword = async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (error) {
      console.error('Error sending password reset email:', error);
      throw error;
    }
  };

  const logout = async () => {
    try {
      localStorage.removeItem('lensdrop_session_token');
      setUser(null);
      setIsAdmin(false);
      setIsFirebaseAuthenticated(false);
      await signOut(auth);
    } catch (error) {
      console.error('Error signing out:', error);
    }
  };

  return (
    <AuthContext.Provider value={{ 
      user, 
      loading,
      isAdmin,
      isFirebaseAuthenticated,
      loginWithGoogle, 
      loginWithEmail, 
      signupWithEmail,
      resetPassword,
      loginWithDemo,
      logout,
      login: loginWithGoogle 
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
