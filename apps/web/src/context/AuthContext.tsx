"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { onAuthStateChanged, signInWithPopup, signOut as firebaseSignOut, User as FirebaseUser } from "firebase/auth";
import { auth, googleProvider, isFirebaseConfigured } from "@/lib/firebase";
import { apiFetch } from "@/lib/api";

export type UserRole = "CREATOR" | "BRAND" | "ADMIN";

export interface PlatformUser {
  id: string;
  firebaseUid: string;
  email: string;
  name: string;
  role: UserRole;
  status: string;
}

interface AuthContextValue {
  user: PlatformUser | null;
  loading: boolean;
  isFirebaseConfigured: boolean;
  signInWithGoogle: (role: UserRole) => Promise<void>;
  signInDev: (role: UserRole, name?: string, companyName?: string) => Promise<void>;
  signOut: () => Promise<void>;
  apiRequest: <T>(path: string, options?: RequestInit) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const DEV_SESSION_KEY = "influencer_io_dev_user";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PlatformUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isFirebaseConfigured && auth) {
      const unsubscribe = onAuthStateChanged(auth, async (fbUser: FirebaseUser | null) => {
        if (fbUser) {
          const savedRole = (localStorage.getItem("influencer_io_pending_role") as UserRole) || "CREATOR";
          setUser({
            id: fbUser.uid,
            firebaseUid: fbUser.uid,
            email: fbUser.email ?? "",
            name: fbUser.displayName ?? "User",
            role: savedRole,
            status: "ACTIVE",
          });
        } else {
          setUser(null);
        }
        setLoading(false);
      });
      return () => unsubscribe();
    }

    const raw = localStorage.getItem(DEV_SESSION_KEY);
    if (raw) {
      try {
        setUser(JSON.parse(raw) as PlatformUser);
      } catch {
        localStorage.removeItem(DEV_SESSION_KEY);
      }
    }
    setLoading(false);
  }, []);

  const signInWithGoogle = async (role: UserRole) => {
    if (!isFirebaseConfigured || !auth) {
      await signInDev(role);
      return;
    }
    localStorage.setItem("influencer_io_pending_role", role);
    const credential = await signInWithPopup(auth, googleProvider);
    const token = await credential.user.getIdToken();
    if (role !== "ADMIN") {
      await apiFetch("/api/auth/register", {
        method: "POST",
        token,
        body: JSON.stringify({
          name: credential.user.displayName ?? "User",
          email: credential.user.email ?? "",
          role,
          companyName: role === "BRAND" ? `${credential.user.displayName ?? "Brand"} Co.` : undefined,
        }),
      }).catch(() => undefined);
    }
  };

  const signInDev = async (role: UserRole, customName?: string, companyName?: string) => {
    const displayName = customName || `Demo ${role.charAt(0) + role.slice(1).toLowerCase()}`;
    const devUser: PlatformUser = {
      id: `dev-${role.toLowerCase()}`,
      firebaseUid: `dev-${role.toLowerCase()}-uid`,
      email: `${role.toLowerCase()}@influencer.io`,
      name: displayName,
      role,
      status: "ACTIVE",
    };
    localStorage.setItem(DEV_SESSION_KEY, JSON.stringify(devUser));
    setUser(devUser);

    if (role !== "ADMIN") {
      await apiFetch("/api/auth/register", {
        method: "POST",
        devUser: {
          uid: devUser.firebaseUid,
          email: devUser.email,
          name: devUser.name,
        },
        body: JSON.stringify({
          name: devUser.name,
          email: devUser.email,
          role,
          companyName: role === "BRAND" ? companyName || `${displayName} Brand` : undefined,
        }),
      }).catch(() => undefined);
    }
  };

  const signOut = async () => {
    if (isFirebaseConfigured && auth) {
      await firebaseSignOut(auth);
    }
    localStorage.removeItem(DEV_SESSION_KEY);
    localStorage.removeItem("influencer_io_pending_role");
    setUser(null);
  };

  const apiRequest = useCallback(
    async <T,>(path: string, options: RequestInit = {}): Promise<T> => {
      if (isFirebaseConfigured && auth?.currentUser) {
        const token = await auth.currentUser.getIdToken();
        return apiFetch<T>(path, { ...options, token });
      }

      if (user) {
        return apiFetch<T>(path, {
          ...options,
          devUser: {
            uid: user.firebaseUid,
            email: user.email,
            name: user.name,
          },
        });
      }

      return apiFetch<T>(path, options);
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isFirebaseConfigured,
        signInWithGoogle,
        signInDev,
        signOut,
        apiRequest,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
