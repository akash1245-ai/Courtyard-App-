import type { Role } from "@courtyard/contracts";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Bell,
  Building2,
  Home,
  LogOut,
  MessageSquareWarning,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/shared/auth/AuthProvider";
import { useSociety } from "@/shared/society";
import styles from "./AppShell.module.css";
import { Avatar } from "./Avatar";
import { Button } from "./Button";

interface NavItem {
  to: string;
  label: string;
  icon: typeof Home;
  end?: boolean;
}

const RESIDENT_NAV: NavItem[] = [
  { to: "/home", label: "Home", icon: Home, end: true },
  { to: "/visits", label: "Visits", icon: Users },
  { to: "/complaints", label: "Complaints", icon: MessageSquareWarning },
  { to: "/notices", label: "Notices", icon: Bell },
];

const SECURITY_NAV: NavItem[] = [{ to: "/gate", label: "Gate", icon: ShieldCheck, end: true }];

const ADMIN_NAV: NavItem[] = [
  { to: "/home", label: "Home", icon: Home, end: true },
  { to: "/visits", label: "Visits", icon: Users },
  { to: "/complaints", label: "Complaints", icon: MessageSquareWarning },
  { to: "/notices", label: "Notices", icon: Bell },
  { to: "/directory", label: "Directory", icon: Building2 },
  { to: "/settings", label: "Settings", icon: Settings },
];

function navForRole(role: Role | undefined): NavItem[] {
  switch (role) {
    case "admin":
      return ADMIN_NAV;
    case "security":
      return SECURITY_NAV;
    case "resident":
    default:
      return RESIDENT_NAV;
  }
}

function roleLabel(role: Role | undefined): string {
  switch (role) {
    case "admin":
      return "Admin";
    case "security":
      return "Security";
    case "resident":
      return "Resident";
    default:
      return "";
  }
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function Brand({ className }: { className?: string }) {
  return (
    <NavLink to="/" className={`${styles.brand} ${className ?? ""}`}>
      <span className={styles.brandMark} aria-hidden="true">
        <svg viewBox="0 0 28 28" width="28" height="28" fill="none">
          <rect width="28" height="28" rx="9" fill="currentColor" />
          <path
            d="M8.5 19.5v-6.25a5.5 5.5 0 0 1 11 0v6.25"
            stroke="#f9ce80"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <circle cx="14" cy="14.5" r="2.1" fill="#ffffff" />
          <path d="M6.5 19.5h15" stroke="#c2ebd7" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </span>
      <span className={styles.brandText}>Courtyard</span>
    </NavLink>
  );
}

function AccountMenu() {
  const { session, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);

  const user = session?.user;
  if (!user) return null;

  const handleLogout = async () => {
    setPending(true);
    try {
      await logout();
      navigate("/login", { replace: true });
    } finally {
      setPending(false);
      setOpen(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          className={styles.accountTrigger}
          aria-label={`${initials(user.name)} ${user.name} ${roleLabel(user.role)} — account menu`}
        >
          <Avatar name={user.name} seed={user.email} size="sm" shape="circle" />
          <span className={styles.accountName}>
            <span className={styles.accountNameText}>{user.name}</span>
            <span className={styles.accountRole}>{roleLabel(user.role)}</span>
          </span>
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.menuOverlay} />
        <Dialog.Content className={styles.menuContent} aria-describedby={undefined}>
          <div className={styles.menuHeader}>
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <Avatar name={user.name} seed={user.email} size="md" shape="circle" />
              <div style={{ minWidth: 0 }}>
                <Dialog.Title className={styles.menuName}>{user.name}</Dialog.Title>
                <p className={styles.menuEmail}>{user.email}</p>
              </div>
            </div>
            <span className={styles.menuRole}>{roleLabel(user.role)}</span>
          </div>
          <Button variant="danger" fullWidth onClick={handleLogout} loading={pending}>
            <LogOut size={18} aria-hidden="true" />
            Log out
          </Button>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export interface AppShellProps {
  children: ReactNode;
}

/**
 * Authenticated application shell. Renders role-derived navigation:
 * bottom tabs (<640px), compact top nav (640–1023px), fixed sidebar (>=1024px).
 */
export function AppShell({ children }: AppShellProps) {
  const { session } = useAuth();
  const { data: society } = useSociety();
  const location = useLocation();
  const role = session?.user.role;
  const nav = navForRole(role);

  return (
    <div className={styles.shell}>
      <a href="#main" className="skip-link">
        Skip to main content
      </a>

      {/* Mobile + compact header */}
      <header className={styles.header}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: 0 }}>
          <Brand />
          {society ? <span className={styles.societyName}>{society.name}</span> : null}
        </div>
        <div className={styles.headerRight}>
          <AccountMenu />
        </div>
      </header>

      {/* Compact top nav (640–1023px) */}
      <nav className={styles.topNav} aria-label="Primary">
        {nav.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className={styles.topNavLink}>
            <item.icon size={18} aria-hidden="true" />
            {item.label}
          </NavLink>
        ))}
      </nav>

      {/* Sidebar (>=1024px) */}
      <aside className={styles.sidebar}>
        <div className={styles.sidebarBrand}>
          <Brand />
        </div>
        {society ? <p className={styles.sidebarSociety}>{society.name}</p> : null}
        <nav className={styles.sideNav} aria-label="Primary">
          {nav.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={styles.sideNavLink}>
              <item.icon size={20} aria-hidden="true" />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className={styles.sidebarFooter}>
          <AccountMenu />
        </div>
      </aside>

      {/* Main content */}
      <main className={styles.main} id="main" tabIndex={-1}>
        <div key={location.pathname} className={styles.routeStage}>
          {children}
        </div>
      </main>

      {/* Bottom tabs (<640px) */}
      <nav className={styles.bottomTabs} aria-label="Primary">
        {nav.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className={styles.bottomTab}>
            <span className={styles.bottomTabIcon}>
              <item.icon size={22} aria-hidden="true" />
            </span>
            {item.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
