import {
  createBrowserRouter,
  isRouteErrorResponse,
  Navigate,
  Outlet,
  type RouteObject,
  useRouteError,
} from "react-router-dom";
import { LoginPage } from "@/features/auth";
import { ComplaintDetailPage, ComplaintsPage, NewComplaintPage } from "@/features/complaints";
import { HomePage } from "@/features/home";
import { EditNoticePage, NewNoticePage, NoticeDetailPage, NoticesPage } from "@/features/notices";
import { DirectoryPage, SettingsPage } from "@/features/society";
import {
  GatePage,
  NewVisitPage,
  NewWalkInPage,
  VisitDetailPage,
  VisitsPage,
} from "@/features/visits";
import {
  AuthProvider,
  landingPathForRole,
  RequireAuth,
  RequireRole,
  useAuth,
} from "@/shared/auth/AuthProvider";
import { AppShell } from "@/ui/AppShell";
import { ErrorPanel } from "@/ui/ErrorPanel";
import { NotFound } from "@/ui/NotFound";

/** Redirect "/" to the role-appropriate landing page. */
function RootRedirect() {
  const { session, restoring } = useAuth();
  if (restoring) return null;
  if (!session) return <Navigate to="/login" replace />;
  return <Navigate to={landingPathForRole(session.user.role)} replace />;
}

/** Protected layout: requires auth, wraps children in AppShell. */
function ProtectedLayout() {
  return (
    <RequireAuth>
      <AppShell>
        <Outlet />
      </AppShell>
    </RequireAuth>
  );
}

/** Route-level error boundary. */
function RouteErrorBoundary() {
  const error = useRouteError();

  let message = "An unexpected error occurred.";
  let requestId: string | undefined;

  if (isRouteErrorResponse(error)) {
    message = error.statusText || message;
  } else if (error instanceof Error) {
    message = error.message;
  }

  return (
    <div style={{ padding: "48px 24px", maxWidth: 720, margin: "0 auto" }}>
      <ErrorPanel
        title="This page hit a problem"
        message={message}
        requestId={requestId}
        onRetry={() => window.location.reload()}
        retryLabel="Reload page"
      />
    </div>
  );
}

const routes: RouteObject[] = [
  {
    path: "/login",
    element: <LoginPage />,
    errorElement: <RouteErrorBoundary />,
  },
  {
    element: <ProtectedLayout />,
    errorElement: <RouteErrorBoundary />,
    children: [
      { path: "/", element: <RootRedirect /> },
      { path: "/home", element: <HomePage /> },
      {
        path: "/visits",
        element: <VisitsPage />,
      },
      {
        path: "/visits/new",
        element: (
          <RequireRole roles={["resident"]}>
            <NewVisitPage />
          </RequireRole>
        ),
      },
      { path: "/visits/:id", element: <VisitDetailPage /> },
      {
        path: "/gate",
        element: (
          <RequireRole roles={["security"]}>
            <GatePage />
          </RequireRole>
        ),
      },
      {
        path: "/gate/new",
        element: (
          <RequireRole roles={["security"]}>
            <NewWalkInPage />
          </RequireRole>
        ),
      },
      { path: "/complaints", element: <ComplaintsPage /> },
      {
        path: "/complaints/new",
        element: (
          <RequireRole roles={["resident"]}>
            <NewComplaintPage />
          </RequireRole>
        ),
      },
      { path: "/complaints/:id", element: <ComplaintDetailPage /> },
      { path: "/notices", element: <NoticesPage /> },
      { path: "/notices/:id", element: <NoticeDetailPage /> },
      {
        path: "/notices/new",
        element: (
          <RequireRole roles={["admin"]}>
            <NewNoticePage />
          </RequireRole>
        ),
      },
      {
        path: "/notices/:id/edit",
        element: (
          <RequireRole roles={["admin"]}>
            <EditNoticePage />
          </RequireRole>
        ),
      },
      {
        path: "/settings",
        element: (
          <RequireRole roles={["admin"]}>
            <SettingsPage />
          </RequireRole>
        ),
      },
      {
        path: "/directory",
        element: (
          <RequireRole roles={["admin"]}>
            <DirectoryPage />
          </RequireRole>
        ),
      },
      { path: "*", element: <NotFound /> },
    ],
  },
];

export const router = createBrowserRouter([
  {
    element: (
      <AuthProvider>
        <Outlet />
      </AuthProvider>
    ),
    errorElement: <RouteErrorBoundary />,
    children: routes,
  },
]);
