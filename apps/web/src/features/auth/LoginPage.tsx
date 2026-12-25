import { emailSchema } from "@courtyard/contracts";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowRight,
  Bell,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { z } from "zod";
import { ApiError } from "@/shared/api/client";
import { landingPathForRole, useAuth } from "@/shared/auth/AuthProvider";
import { Avatar } from "@/ui/Avatar";
import { Button } from "@/ui/Button";
import { ErrorPanel } from "@/ui/ErrorPanel";
import { ErrorSummary, type ErrorSummaryItem } from "@/ui/ErrorSummary";
import { FormField } from "@/ui/FormField";
import { InlineNotice } from "@/ui/InlineNotice";
import { useAnnouncer } from "@/ui/LiveRegion";
import styles from "./LoginPage.module.css";

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password."),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const DEMO_ACCOUNTS = [
  {
    role: "Resident",
    name: "Mira Shah",
    email: "mira@example.test",
    initials: "MS",
    tone: "resident" as const,
  },
  {
    role: "Admin",
    name: "Society Admin",
    email: "admin@example.test",
    initials: "SA",
    tone: "admin" as const,
  },
  {
    role: "Security",
    name: "Gate Desk",
    email: "gate@example.test",
    initials: "GD",
    tone: "security" as const,
  },
];

const DEMO_PASSWORD = import.meta.env.DEV ? "Courtyard!Demo42" : "";

function BrandMark() {
  return (
    <span className={styles.brandMark} aria-hidden="true">
      <svg viewBox="0 0 28 28" width="32" height="32" fill="none">
        <rect width="28" height="28" rx="9" fill="#ffffff" fillOpacity="0.14" />
        <rect x="0.5" y="0.5" width="27" height="27" rx="8.5" stroke="#ffffff" strokeOpacity="0.22" />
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
  );
}

function HeroArt() {
  return (
    <svg
      className={styles.heroArt}
      aria-hidden="true"
      viewBox="0 0 430 210"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <pattern id="win" width="32" height="34" patternUnits="userSpaceOnUse">
          <path fill="#1e4d44" d="M5 6h14v19H5z" />
          <path fill="#f6d591" d="M5 6h6v19H5z" />
        </pattern>
      </defs>
      <circle cx="284" cy="97" r="78" fill="#f9ce80" opacity="0.92" />
      <path fill="#4f9482" d="M0 210Q130 63 260 170T460 135V220Z" opacity="0.88" />
      <path fill="#84bca8" d="M136 210V75l72-30v165M316 210V94l82-30v146" />
      <path fill="#e7a670" d="M201 210V79h73v131M95 210V126h77v84" />
      <path
        fill="url(#win)"
        d="M142 210V79h55v131M202 210V86h68v124M320 210V100h76v110M99 210V130h70v80"
      />
      <path fill="#206e5a" d="M0 210q70-90 140-14 60-80 136-6 70-98 160-33v53Z" />
      <path fill="#b7d5a1" d="M90 210q50-42 102-10 66-38 125 10" />
    </svg>
  );
}

export function LoginPage() {
  const { session, restoring, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { announce } = useAnnouncer();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<ApiError | null>(null);
  const [selectedDemo, setSelectedDemo] = useState<string | null>(null);
  const errorSummaryRef = useRef<HTMLDivElement>(null);

  const from = (location.state as { from?: string } | null)?.from;
  const reason = (location.state as { reason?: string } | null)?.reason;

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  // Already signed in — redirect by role.
  if (!restoring && session) {
    return <Navigate to={from ?? landingPathForRole(session.user.role)} replace />;
  }

  const summaryItems: ErrorSummaryItem[] = Object.entries(errors).map(([field, err]) => ({
    field,
    message: err?.message ?? "Invalid value",
  }));

  const fillDemoAccount = (email: string, roleLabel: string) => {
    setValue("email", email, { shouldValidate: false, shouldDirty: true });
    setValue("password", DEMO_PASSWORD, { shouldValidate: false, shouldDirty: true });
    clearErrors();
    setServerError(null);
    setSelectedDemo(email);
    announce(`${roleLabel} demo account filled. Press Sign in to continue.`);
  };

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      const next = await login(values.email, values.password);
      announce("Signed in. Welcome back, " + next.user.name + ".");
      const target = from ?? landingPathForRole(next.user.role);
      navigate(target, { replace: true });
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.fields.length > 0) {
          for (const f of err.fields) {
            const fieldPath = f.path === "password" ? "password" : "email";
            setError(fieldPath, {
              type: "server",
              message: f.message,
            });
          }
          errorSummaryRef.current?.focus();
        } else {
          setServerError(err);
        }
      } else {
        setServerError(
          new ApiError({
            status: 0,
            code: "NETWORK_ERROR",
            message: "Could not reach the server. Check your connection and try again.",
          }),
        );
      }
    }
  });

  return (
    <div className={styles.page}>
      <div className={styles.split}>
        {/* Editorial Hero Panel */}
        <section className={styles.hero} aria-label="About Courtyard">
          <div className={styles.heroGridPattern} aria-hidden="true" />
          <HeroArt />

          <div className={styles.heroTop}>
            <div className={styles.brandLockup}>
              <BrandMark />
              <span className={styles.brandName}>Courtyard</span>
            </div>
            <span className={styles.heroPill}>
              <Sparkles size={13} aria-hidden="true" />
              Community OS
            </span>
          </div>

          <div className={styles.heroBody}>
            <h1 className={styles.heroTitle}>Welcome home.</h1>
            <p className={styles.heroCopy}>
              Visitor approvals, live gate entry, maintenance requests and society notices — all in
              one calm space built for residents, security and admins.
            </p>

            <ul className={styles.featureList} aria-label="Platform highlights">
              <li className={styles.featureItem}>
                <span className={styles.featureIcon} aria-hidden="true">
                  <Users size={18} />
                </span>
                <div>
                  <span className={styles.featureTitle}>One-tap visitor approvals</span>
                  <span className={styles.featureDesc}>Approve or reject arrivals in seconds</span>
                </div>
              </li>
              <li className={styles.featureItem}>
                <span className={styles.featureIcon} aria-hidden="true">
                  <ShieldCheck size={18} />
                </span>
                <div>
                  <span className={styles.featureTitle}>Live gate register</span>
                  <span className={styles.featureDesc}>Real-time entry and exit visibility</span>
                </div>
              </li>
              <li className={styles.featureItem}>
                <span className={styles.featureIcon} aria-hidden="true">
                  <Bell size={18} />
                </span>
                <div>
                  <span className={styles.featureTitle}>Notices &amp; complaints</span>
                  <span className={styles.featureDesc}>Track updates with clear timelines</span>
                </div>
              </li>
            </ul>
          </div>

          <p className={styles.heroFooter}>Private, role-based access for your residential society.</p>
        </section>

        {/* Elevated Sign-in Card Panel */}
        <main className={styles.formPanel}>
          <div className={styles.formCard}>
            <div className={styles.formHeader}>
              <span className={styles.formEyebrow}>Sign in</span>
              <h2 className={styles.formTitle}>Access your society</h2>
              <p className={styles.formSubtitle}>
                Enter the email and password provided by your society admin.
              </p>
            </div>

            {reason === "session-expired" ? (
              <div className={styles.sessionNotice}>
                <InlineNotice tone="warning" title="Session expired">
                  Please sign in again to continue.
                </InlineNotice>
              </div>
            ) : null}

            {serverError ? (
              <ErrorPanel
                title="Sign in failed"
                message={serverError.message}
                requestId={serverError.requestId || undefined}
              />
            ) : null}

            {summaryItems.length > 0 ? (
              <ErrorSummary ref={errorSummaryRef} errors={summaryItems} />
            ) : null}

            <form className={styles.form} onSubmit={onSubmit} noValidate>
              <FormField label="Email address" error={errors.email?.message} htmlFor="login-email">
                <div className={styles.inputWrap}>
                  <span className={styles.inputIcon} aria-hidden="true">
                    <Mail size={18} />
                  </span>
                  <input
                    id="login-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    spellCheck={false}
                    placeholder="name@example.com…"
                    className={`input ${styles.inputWithIcon}`}
                    aria-invalid={errors.email ? "true" : undefined}
                    {...register("email")}
                  />
                </div>
              </FormField>

              <FormField label="Password" error={errors.password?.message} htmlFor="login-password">
                <div className={styles.inputWrap}>
                  <span className={styles.inputIcon} aria-hidden="true">
                    <Lock size={18} />
                  </span>
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password…"
                    className={`input ${styles.inputWithIcon} ${styles.inputWithToggle}`}
                    aria-invalid={errors.password ? "true" : undefined}
                    {...register("password")}
                  />
                  <button
                    type="button"
                    className={styles.revealBtn}
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? (
                      <EyeOff size={18} aria-hidden="true" />
                    ) : (
                      <Eye size={18} aria-hidden="true" />
                    )}
                  </button>
                </div>
              </FormField>

              <Button
                type="submit"
                fullWidth
                loading={isSubmitting}
                disabled={isSubmitting}
                className={styles.submitBtn}
              >
                {isSubmitting ? "Signing in…" : "Sign in"}
                {!isSubmitting ? (
                  <ArrowRight size={17} aria-hidden="true" className={styles.submitArrow} />
                ) : null}
              </Button>
            </form>

            {import.meta.env.DEV ? (
              <div className={styles.demoSection}>
                <div className={styles.demoDivider}>
                  <span>Quick demo access</span>
                </div>
                <div className={styles.demoGrid}>
                  {DEMO_ACCOUNTS.map((account) => {
                    const isSelected = selectedDemo === account.email;
                    return (
                      <button
                        key={account.email}
                        type="button"
                        className={`${styles.demoCard} ${isSelected ? styles.demoCardActive : ""}`}
                        onClick={() => fillDemoAccount(account.email, account.role)}
                      >
                        <Avatar
                          name={account.name}
                          seed={account.email}
                          size="sm"
                          shape="rounded"
                          tone={
                            account.tone === "admin"
                              ? "pending"
                              : account.tone === "security"
                                ? "info"
                                : "primary"
                          }
                        />
                        <span className={styles.demoInfo}>
                          <span className={styles.demoRole}>{account.role}</span>
                          <span className={styles.demoEmail}>{account.email}</span>
                        </span>
                        <ArrowRight size={15} className={styles.demoArrow} aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        </main>
      </div>
    </div>
  );
}
