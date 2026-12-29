import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut as fbSignOut,
  updateProfile,
  type User,
} from "firebase/auth";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { auth, googleProvider, isFirebaseConfigured } from "../lib/firebase";
import { upsertUserProfile } from "./userRepository";

export interface AuthContextValue {
  user: User | null;
  loading: boolean;
  configured: boolean;
  error: string | null;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  signUpWithEmail: (email: string, password: string, displayName?: string) => Promise<boolean>;
  signInWithGoogle: () => Promise<boolean>;
  resetPassword: (email: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function friendlyAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? "";
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Incorrect email or password.";
    case "auth/invalid-email":
      return "Enter a valid email address.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Try signing in instead.";
    case "auth/weak-password":
      return "Password must be at least 6 characters.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a moment and try again.";
    case "auth/popup-closed-by-user":
      return "Sign-in popup was closed before finishing.";
    case "auth/unauthorized-domain":
      return "This domain isn't authorized in Firebase Auth settings yet.";
    case "auth/network-request-failed":
      return "Network error. Check your connection and try again.";
    default:
      return (err as { message?: string })?.message ?? "Authentication failed. Please try again.";
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!auth) {
      setLoading(false);
      return;
    }
    // Resolve any pending Google redirect sign-in.
    getRedirectResult(auth).catch((e) => {
      setError(friendlyAuthError(e));
    });

    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setLoading(false);
      if (nextUser) {
        void upsertUserProfile(nextUser.uid, {
          displayName: nextUser.displayName,
          email: nextUser.email,
          photoURL: nextUser.photoURL,
        }).catch(() => {
          /* Firestore may still be initializing or offline */
        });
      }
    });
    return unsub;
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    if (!auth) {
      setError("Firebase Authentication is not configured.");
      return false;
    }
    setError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      return true;
    } catch (e) {
      setError(friendlyAuthError(e));
      return false;
    }
  }, []);

  const signUpWithEmail = useCallback(
    async (email: string, password: string, displayName?: string) => {
      if (!auth) {
        setError("Firebase Authentication is not configured.");
        return false;
      }
      setError(null);
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const trimmedName = displayName?.trim();
        if (trimmedName) {
          await updateProfile(cred.user, { displayName: trimmedName });
        }
        await upsertUserProfile(cred.user.uid, {
          displayName: trimmedName || cred.user.displayName,
          email: cred.user.email,
          photoURL: cred.user.photoURL,
        }).catch(() => {});
        return true;
      } catch (e) {
        setError(friendlyAuthError(e));
        return false;
      }
    },
    [],
  );

  const signInWithGoogle = useCallback(async () => {
    if (!auth) {
      setError("Firebase Authentication is not configured.");
      return false;
    }
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      return true;
    } catch (e) {
      const code = (e as { code?: string })?.code ?? "";
      if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") {
        try {
          await signInWithRedirect(auth, googleProvider);
          return true;
        } catch (redirErr) {
          setError(friendlyAuthError(redirErr));
          return false;
        }
      }
      setError(friendlyAuthError(e));
      return false;
    }
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    if (!auth) {
      setError("Firebase Authentication is not configured.");
      return false;
    }
    setError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      return true;
    } catch (e) {
      setError(friendlyAuthError(e));
      return false;
    }
  }, []);

  const signOut = useCallback(async () => {
    if (!auth) return;
    setError(null);
    await fbSignOut(auth);
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      configured: isFirebaseConfigured,
      error,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      resetPassword,
      signOut,
      clearError,
    }),
    [
      user,
      loading,
      error,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      resetPassword,
      signOut,
      clearError,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
