import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { api, loadToken, setToken, User } from "@/src/api";

type Ctx = {
  user: User | null;
  loading: boolean;
  signin: (email: string, password: string) => Promise<User>;
  signup: (b: { email: string; password: string; name: string; role: "client" | "freelancer" }) => Promise<User>;
  signout: () => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthCtx = createContext<Ctx | null>(null);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const t = await loadToken();
      if (!t) {
        setUser(null);
        return;
      }
      const me = await api.me();
      setUser(me);
    } catch {
      await setToken(null);
      setUser(null);
    }
  }, []);

  useEffect(() => {
    (async () => {
      await refresh();
      setLoading(false);
    })();
  }, [refresh]);

  const signin = useCallback(async (email: string, password: string) => {
    const { token, user } = await api.login(email, password);
    await setToken(token);
    setUser(user);
    return user;
  }, []);

  const signup = useCallback(
    async (b: { email: string; password: string; name: string; role: "client" | "freelancer" }) => {
      const { token, user } = await api.signup(b);
      await setToken(token);
      setUser(user);
      return user;
    },
    [],
  );

  const signout = useCallback(async () => {
    await setToken(null);
    setUser(null);
  }, []);

  const value = useMemo<Ctx>(() => ({ user, loading, signin, signup, signout, refresh }), [user, loading, signin, signup, signout, refresh]);

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error("useAuth used outside provider");
  return ctx;
};
