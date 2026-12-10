"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuth, UserRole } from "@/context/AuthContext";

const ROLE_REDIRECT: Record<UserRole, string> = {
  CREATOR: "/creator",
  BRAND: "/brand",
  ADMIN: "/admin",
};

function LoginContent() {
  const searchParams = useSearchParams();
  const initialRole = (searchParams.get("role") as UserRole) || "CREATOR";
  const [role, setRole] = useState<UserRole>(
    ["CREATOR", "BRAND", "ADMIN"].includes(initialRole) ? initialRole : "CREATOR"
  );
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { signInWithGoogle, signInDev, isFirebaseConfigured } = useAuth();
  const router = useRouter();

  const handleGoogleSignIn = async () => {
    try {
      setError(null);
      await signInWithGoogle(role);
      router.push(ROLE_REDIRECT[role]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    }
  };

  const handleDevLogin = async () => {
    await signInDev(role, name.trim() || undefined);
    router.push(ROLE_REDIRECT[role]);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center px-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/80 p-8">
        <Link href="/" className="text-xs text-slate-400 hover:text-white transition">
          &larr; Back to portal selection
        </Link>

        <h1 className="text-2xl font-bold text-white mt-4">Sign in to Influencer.io</h1>
        <p className="text-sm text-slate-400 mt-1">
          Authenticate as a Creator, Brand, or Admin.
        </p>

        <div className="grid grid-cols-3 gap-2 mt-6">
          {(["CREATOR", "BRAND", "ADMIN"] as UserRole[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRole(r)}
              className={`py-2 rounded-lg text-xs font-semibold border transition ${
                role === r
                  ? "bg-indigo-600 border-indigo-500 text-white"
                  : "bg-slate-800/60 border-slate-700 text-slate-300 hover:bg-slate-800"
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
            {error}
          </div>
        )}

        <div className="mt-6 space-y-3">
          {isFirebaseConfigured && (
            <button
              type="button"
              onClick={handleGoogleSignIn}
              className="w-full py-2.5 px-4 rounded-lg bg-white text-slate-900 font-semibold text-sm hover:bg-slate-200 transition"
            >
              Continue with Google (Firebase)
            </button>
          )}

          <div className="space-y-2 pt-2">
            <label className="block text-xs text-slate-400">
              Local Dev Session Name (optional)
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={`Demo ${role.toLowerCase()}`}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
            <button
              type="button"
              onClick={handleDevLogin}
              className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 text-white font-semibold text-sm hover:bg-indigo-500 transition"
            >
              Continue in Dev Mode as {role}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
      <LoginContent />
    </Suspense>
  );
}
