"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { UNAUTHORIZED_EVENT, createClient } from "@/lib/api";
import { DB_COOKIE, dbFrom } from "@/lib/session";

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

// The database choice is a cookie (not localStorage) so the server and middleware can read it too.
// Only a UI preference: never anything secret.
function readSavedDb() {
  return dbFrom(document.cookie.match(new RegExp(`(?:^|; )${DB_COOKIE}=([^;]*)`))?.[1]);
}
function saveDb(db) {
  document.cookie = `${DB_COOKIE}=${db}; Path=/; Max-Age=${60 * 60 * 24 * 365}; SameSite=Lax`;
}

/**
 * initial = { db, user, session } verified on the server (portal layout). With it the provider is
 * ready immediately; without it (login page) it asks the backend from the browser.
 */
export function AuthProvider({ initial = null, children }) {
  const [db, setDbState] = useState(initial?.db ?? "mysql");
  const [auth, setAuth] = useState(initial && { user: initial.user, session: initial.session });
  const [ready, setReady] = useState(Boolean(initial));
  const api = useMemo(() => createClient(db), [db]);

  // Ask the backend who we are; the HttpOnly cookie is sent automatically.
  const loadMe = useCallback(async (which) => {
    try {
      setAuth(await createClient(which).me());
    } catch {
      setAuth(null);
    }
  }, []);

  useEffect(() => {
    if (initial) return;
    const saved = readSavedDb();
    setDbState(saved);
    loadMe(saved).finally(() => setReady(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadMe]);

  useEffect(() => {
    const onUnauthorized = (e) => e.detail?.db === db && setAuth(null);
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [db]);

  const setDb = useCallback(
    async (next) => {
      setDbState(next);
      saveDb(next);
      setAuth(null);
      await loadMe(next); // each backend has its own session cookie
    },
    [loadMe],
  );

  const login = useCallback(async (form) => setAuth(await api.login(form)), [api]);
  const signup = useCallback(async (form) => setAuth(await api.register(form)), [api]);
  const logout = useCallback(async () => {
    try { await api.logout(); } finally { setAuth(null); }
  }, [api]);

  const value = { db, setDb, api, user: auth?.user ?? null, session: auth?.session ?? null, ready, login, signup, logout };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
