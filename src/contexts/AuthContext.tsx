import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { 
  User, 
  onAuthStateChanged, 
  signInWithPopup, 
  GoogleAuthProvider, 
  signOut,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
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
  emailVerified?: boolean;
  role?: string;
  isLocalSession?: boolean;
  providerData?: Array<{ providerId: string }>;
}

interface AuthResult {
  user: User;
  isAdmin: boolean;
  needsAdminVerification: boolean;
}

interface AuthContextType {
  user: User | LensDropUser | null;
  loading: boolean;
  isAdmin: boolean;
  isEmailVerified: boolean;
  needsAdminVerification: boolean;
  isFirebaseAuthenticated: boolean;
  loginWithGoogle: () => Promise<AuthResult>;
  loginWithEmail: (email: string, pass: string) => Promise<AuthResult>;
  signupWithEmail: (email: string, pass: string, fullName?: string) => Promise<AuthResult>;
  sendVerificationEmail: () => Promise<void>;
  refreshVerificationStatus: () => Promise<boolean>;
  resetPassword: (email: string) => Promise<void>;
  loginWithDemo: (email?: string, displayName?: string) => Promise<LensDropUser>;
  logout: () => Promise<void>;
  login: () => Promise<AuthResult>; // Keep for backward compatibility
}

const AuthContext = createContext<AuthContextType | null>(null);

function readSavedDemoSession(): LensDropUser | null {
  try {
    const savedSession = localStorage.getItem('lensdrop_session_token');
    if (savedSession) {
      const parsed = JSON.parse(savedSession);
      // Never allow admin role via local demo session
      if (parsed?.email && parsed?.isLocalSession && !isAdminEmail(parsed.email) && parsed.role !== 'admin') {
        const emailLower = parsed.email.toLowerCase().trim();
        return {
          uid: parsed.uid || `user_${emailLower.replace(/[^a-zA-Z0-9]/g, '_')}`,
          email: parsed.email,
          displayName: parsed.displayName || parsed.email.split('@')[0],
          photoURL: parsed.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(parsed.displayName || parsed.email)}&background=6366f1&color=fff&bold=true`,
          emailVerified: false,
          role: 'user',
          isLocalSession: true,
          providerData: []
        };
      } else if (parsed?.role === 'admin' || isAdminEmail(parsed?.email)) {
        // Purge any legacy local admin bypass token
        localStorage.removeItem('lensdrop_session_token');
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
  const [isEmailVerified, setIsEmailVerified] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [needsAdminVerification, setNeedsAdminVerification] = useState(false);

  const syncFirebaseUserState = useCallback(async (currentUser: User) => {
    const verified = Boolean(currentUser.emailVerified);
    let adminCandidate = isAdminEmail(currentUser.email);

    setIsFirebaseAuthenticated(true);
    setIsEmailVerified(verified);
    setUser(currentUser);
    setIsAdmin(adminCandidate && verified);
    setNeedsAdminVerification(adminCandidate && !verified);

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
          role: adminCandidate && verified ? 'admin' : 'user'
        });
      } else {
        const existingRole = userSnap.data()?.role;
        if (existingRole === 'admin') {
          adminCandidate = true;
          setIsAdmin(verified);
          setNeedsAdminVerification(!verified);
        } else if (adminCandidate && verified && existingRole !== 'admin') {
          await setDoc(userRef, { role: 'admin' }, { merge: true });
        }
      }
    } catch (error) {
      console.warn("Notice: Firestore user sync skipped or offline:", error);
    }

    return {
      isAdmin: adminCandidate && verified,
      needsAdminVerification: adminCandidate && !verified
    };
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        localStorage.removeItem('lensdrop_session_token');
        await syncFirebaseUserState(currentUser);
      } else {
        setIsFirebaseAuthenticated(false);
        setIsEmailVerified(false);
        setIsAdmin(false);
        setNeedsAdminVerification(false);

        const demoSession = readSavedDemoSession();
        setUser(demoSession);
      }

      setLoading(false);
    });
    return unsubscribe;
  }, [syncFirebaseUserState]);

  const sendVerificationEmail = async () => {
    if (!auth.currentUser) {
      throw new Error('No authenticated user session found. Please sign in again.');
    }
    await sendEmailVerification(auth.currentUser, {
      url: `${window.location.origin}/admin/verify-email`,
      handleCodeInApp: false
    });
  };

  const refreshVerificationStatus = async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    // Force refresh ID token so Firestore rules receive updated email_verified: true claim
    await auth.currentUser.getIdToken(true);
    const refreshedUser = auth.currentUser;
    const status = await syncFirebaseUserState(refreshedUser);
    return Boolean(refreshedUser.emailVerified && status.isAdmin);
  };

  const loginWithGoogle = async (): Promise<AuthResult> => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      const result = await signInWithPopup(auth, provider);
      localStorage.removeItem('lensdrop_session_token');
      const status = await syncFirebaseUserState(result.user);
      return {
        user: result.user,
        isAdmin: status.isAdmin,
        needsAdminVerification: status.needsAdminVerification
      };
    } catch (error: any) {
      if (error?.code === 'auth/unauthorized-domain' || error?.message?.includes('unauthorized-domain')) {
        console.warn('Firebase Google Auth Notice: The current domain is not yet authorized in Firebase Console settings. Please add it to Firebase Console > Authentication > Settings > Authorized domains, or sign in with Email & Password.');
      } else {
        console.error('Error signing in with Google:', error);
      }
      throw error;
    }
  };

  // Demo login strictly restricted to non-admin photographer preview only
  const loginWithDemo = async (
    email = 'demo.photographer@lensdrop.pro',
    displayName = 'Demo Studio'
  ): Promise<LensDropUser> => {
    const emailLower = email.toLowerCase().trim();
    if (isAdminEmail(emailLower)) {
      throw new Error('Admin accounts require verified Firebase authentication and email verification.');
    }
    const demoUser: LensDropUser = {
      uid: `user_${emailLower.replace(/[^a-zA-Z0-9]/g, '_')}`,
      email: emailLower,
      displayName: displayName || emailLower.split('@')[0],
      photoURL: `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName || emailLower)}&background=6366f1&color=fff&bold=true`,
      emailVerified: false,
      role: 'user',
      isLocalSession: true,
      providerData: []
    };

    localStorage.setItem('lensdrop_session_token', JSON.stringify(demoUser));
    setIsFirebaseAuthenticated(false);
    setIsEmailVerified(false);
    setIsAdmin(false);
    setNeedsAdminVerification(false);
    setUser(demoUser);

    return demoUser;
  };

  const loginWithEmail = async (email: string, pass: string): Promise<AuthResult> => {
    try {
      const result = await signInWithEmailAndPassword(auth, email.trim(), pass);
      localStorage.removeItem('lensdrop_session_token');
      const status = await syncFirebaseUserState(result.user);

      // If this is an admin email that hasn't been verified yet, send verification email automatically
      if (status.needsAdminVerification) {
        try {
          await sendEmailVerification(result.user, {
            url: `${window.location.origin}/admin/verify-email`,
            handleCodeInApp: false
          });
        } catch (verifyErr) {
          console.warn('Auto verification email skipped (rate-limited or already sent):', verifyErr);
        }
      }

      return {
        user: result.user,
        isAdmin: status.isAdmin,
        needsAdminVerification: status.needsAdminVerification
      };
    } catch (error) {
      console.error('Error signing in with Email:', error);
      throw error;
    }
  };

  const signupWithEmail = async (email: string, pass: string, fullName?: string): Promise<AuthResult> => {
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
      localStorage.removeItem('lensdrop_session_token');

      // Send verification email right after signup
      try {
        await sendEmailVerification(result.user, {
          url: `${window.location.origin}/admin/verify-email`,
          handleCodeInApp: false
        });
      } catch (verifyErr) {
        console.warn('Could not send initial verification email:', verifyErr);
      }

      const status = await syncFirebaseUserState(result.user);
      return {
        user: result.user,
        isAdmin: status.isAdmin,
        needsAdminVerification: status.needsAdminVerification
      };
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
      setIsEmailVerified(false);
      setNeedsAdminVerification(false);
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
      isEmailVerified,
      needsAdminVerification,
      isFirebaseAuthenticated,
      loginWithGoogle, 
      loginWithEmail, 
      signupWithEmail,
      sendVerificationEmail,
      refreshVerificationStatus,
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
