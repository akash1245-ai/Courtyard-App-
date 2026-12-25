import type { components, Role } from "@courtyard/contracts";
import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { api, getCsrfToken, setCsrfToken, UNAUTHORIZED_EVENT, unwrap } from "@/shared/api/client";
import { LoadingSkeleton } from "@/ui/LoadingSkeleton";
import { PermissionDenied } from "@/ui/PermissionDenied";

export type Session = components["schemas"]["Session"];
export type User = components["schemas"]["User"];

interface AuthContextValue {
  session: Session | null;
  /** True while the initial GET /me is in flight. */
  restoring: boolean;
  login: (email: string, password: string) => Promise<Session>;
  logout: () => Promise<void>;
  refresh: () => Promise<Session | null>;
  /** Role-based landing path after login. */
  landingPath: (role: Role) => string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function landingPathForRole(role: Role): string {
  return role === "security" ? "/gate" : "/home";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [restoring, setRestoring] = useState(true);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const clearSession = useCallback(() => {
    setSession(null);
    setCsrfToken(null);
    queryClient.clear();
  }, [queryClient]);

  const applySession = useCallback((next: Session) => {
    setSession(next);
    setCsrfToken(next.csrf);
  }, []);

  // Restore session on mount via GET /me.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await unwrap(api.GET("/me"));
        if (!cancelled) applySession(data);
      } catch {
        if (!cancelled) clearSession();
      } finally {
        if (!cancelled) setRestoring(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applySession, clearSession]);

  // Listen for 401 broadcasts from the API client.
  useEffect(() => {
    const onUnauthorized = () => {
      clearSession();
      navigate("/login", {
        replace: true,
        state: { reason: "session-expired" },
      });
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [clearSession, navigate]);

  const login = useCallback(
    async (email: string, password: string): Promise<Session> => {
      const data = await unwrap(
        api.POST("/login", {
          body: { email, password },
        }),
      );
      applySession(data);
      return data;
    },
    [applySession],
  );

  const logout = useCallback(async () => {
    try {
      await api.POST("/logout", {
        params: {
          header: {
            "X-CSRF-Token": getCsrfToken() ?? "",
          },
        },
      });
    } catch {
      // Best-effort — clear local state regardless.
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const refresh = useCallback(async (): Promise<Session | null> => {
    try {
      const data = await unwrap(api.GET("/me"));
      applySession(data);
      return data;
    } catch {
      clearSession();
      return null;
    }
  }, [applySession, clearSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      restoring,
      login,
      logout,
      refresh,
      landingPath: landingPathForRole,
    }),
    [session, restoring, login, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within <AuthProvider>");
  return ctx;
}

// ---------------------------------------------------------------------------
// Route guards
// ---------------------------------------------------------------------------

export function RequireAuth({ children }: { children: ReactNode }) {
  const { session, restoring } = useAuth();
  const location = useLocation();

  if (restoring) {
    return (
      <div style={{ padding: "48px 24px", maxWidth: 1200, margin: "0 auto" }}>
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }

  return <>{children}</>;
}

export interface RequireRoleProps {
  roles: Role[];
  children: ReactNode;
  /** When true, redirect to the user's landing page instead of showing 403. */
  redirectOnDeny?: boolean;
}

export function RequireRole({ roles, children, redirectOnDeny = false }: RequireRoleProps) {
  const { session } = useAuth();
  const role = session?.user.role;

  if (!role || !roles.includes(role)) {
    if (redirectOnDeny && role) {
      return <Navigate to={landingPathForRole(role)} replace />;
    }
    return <PermissionDenied homePath={role ? landingPathForRole(role) : "/"} />;
  }

  return <>{children}</>;
}
