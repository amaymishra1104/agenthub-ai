"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { logger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/client";
import { AuthSplitShell } from "@/components/auth-split-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type SupabaseLikeError = {
  message?: string;
  code?: string;
};

function getErrorDetails(error: unknown): {
  normalizedMessage: string;
  code: string;
} {
  const maybeError = error as SupabaseLikeError;
  const message = error instanceof Error ? error.message : String(error);

  return {
    normalizedMessage: message.toLowerCase(),
    code:
      typeof maybeError?.code === "string"
        ? maybeError.code.toLowerCase()
        : "",
  };
}

function shouldAttemptSignupFallback(error: unknown): boolean {
  const { normalizedMessage, code } = getErrorDetails(error);

  return (
    normalizedMessage.includes("error sending confirmation email") ||
    normalizedMessage.includes("confirmation email") ||
    normalizedMessage.includes("redirect") ||
    code === "redirect_url_not_allowed"
  );
}

function isAlreadyRegisteredError(error: unknown): boolean {
  const { normalizedMessage } = getErrorDetails(error);

  return (
    normalizedMessage.includes("user already registered") ||
    normalizedMessage.includes("already registered")
  );
}

function resolveEmailRedirectTo(): string {
  const configuredRedirect = process.env.NEXT_PUBLIC_AUTH_REDIRECT_TO;

  if (configuredRedirect) {
    return configuredRedirect;
  }

  return "https://agenthub-ai-ujxo.onrender.com/auth/confirm";
}

function getSignupErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const normalized = message.toLowerCase();

  if (
    normalized.includes("rate limit") ||
    normalized.includes("too many requests") ||
    normalized.includes("email rate limit") ||
    normalized.includes("over_email_send_rate_limit") ||
    normalized.includes("email rate limit exceeded")
  ) {
    return "Too many confirmation emails have been requested recently. Please wait a while before trying again.";
  }

  if (
    normalized.includes("error sending confirmation email") ||
    normalized.includes("confirmation email") ||
    normalized.includes("email provider")
  ) {
    return "We could not send a confirmation email right now. Please try again in a moment. If this keeps happening, ask support to check Supabase Auth email/SMTP settings.";
  }

  if (
    normalized.includes("user already registered") ||
    normalized.includes("already registered")
  ) {
    return "An account with this email already exists. Please log in instead.";
  }

  if (normalized.includes("invalid email")) {
    return "Please enter a valid email address.";
  }

  if (normalized.includes("password") && normalized.includes("weak")) {
    return "Please choose a stronger password.";
  }

  return "Unable to create your account. Please try again.";
}

export default function SignupPage() {
  const router = useRouter();
  const supabase = createClient();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  async function handleSignup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setErrorMessage("");
    setSuccessMessage("");

    if (loading) {
      return;
    }

    const trimmedEmail = email.trim();

    if (!trimmedEmail || !password || !confirmPassword) {
      setErrorMessage("Please fill in all fields.");
      return;
    }

    if (password.length < 6) {
      setErrorMessage("Password must be at least 6 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(trimmedEmail)) {
      setErrorMessage("Please enter a valid email address.");
      return;
    }

    setLoading(true);

    try {
      const emailRedirectTo = resolveEmailRedirectTo();

      let { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          emailRedirectTo,
        },
      });

      if (error && shouldAttemptSignupFallback(error)) {
        logger.warn(
          "Primary signup failed. Retrying without custom redirect URL",
          { code: getErrorDetails(error).code }
        );

        const fallbackSignupResult = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            emailRedirectTo,
          },
        });

        data = fallbackSignupResult.data;
        error = fallbackSignupResult.error;

        if (error && isAlreadyRegisteredError(error)) {
          const { error: resendError } = await supabase.auth.resend({
            type: "signup",
            email: trimmedEmail,
          });

          if (!resendError) {
            setSuccessMessage(
              "Account created. We just sent a fresh confirmation email. Please check your inbox."
            );

            setPassword("");
            setConfirmPassword("");

            return;
          }

          logger.error("Resend confirmation error", resendError);
        }
      }

      if (error) {
        logger.error("Supabase signup error", error);
        throw error;
      }

      if (data.session) {
        setSuccessMessage("Account created successfully. Redirecting...");

        router.push("/dashboard");
        router.refresh();

        return;
      }

      setSuccessMessage(
        "Account created successfully. Please check your email and click the confirmation link."
      );

      setPassword("");
      setConfirmPassword("");
    } catch (error) {
      logger.error("Signup error", error);
      setErrorMessage(getSignupErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthSplitShell>
      <div className="rounded-xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <div className="mb-7">
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Create account
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Create your AgentHub account to build agents from your documents.
          </p>
        </div>

        <form onSubmit={handleSignup} className="space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="signup-email" className="text-sm font-medium">
              Email
            </Label>
            <Input
              id="signup-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              disabled={loading}
              className="h-11 bg-background text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="signup-password" className="text-sm font-medium">
              Password
            </Label>
            <div className="relative">
              <Input
                id="signup-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Create a password"
                autoComplete="new-password"
                disabled={loading}
                className="h-11 bg-background pr-11 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((current) => !current)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-r-md text-muted-foreground transition hover:text-foreground"
              >
                {showPassword ? (
                  <EyeOff size={16} strokeWidth={1.75} />
                ) : (
                  <Eye size={16} strokeWidth={1.75} />
                )}
              </button>
            </div>
            <p className="text-xs text-muted-foreground">
              Minimum 6 characters.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="confirm-password" className="text-sm font-medium">
              Confirm password
            </Label>
            <div className="relative">
              <Input
                id="confirm-password"
                type={showConfirmPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="Confirm your password"
                autoComplete="new-password"
                disabled={loading}
                className="h-11 bg-background pr-11 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((current) => !current)}
                aria-label={
                  showConfirmPassword
                    ? "Hide confirm password"
                    : "Show confirm password"
                }
                className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-r-md text-muted-foreground transition hover:text-foreground"
              >
                {showConfirmPassword ? (
                  <EyeOff size={16} strokeWidth={1.75} />
                ) : (
                  <Eye size={16} strokeWidth={1.75} />
                )}
              </button>
            </div>
          </div>

          <div aria-live="polite" className="space-y-2">
            {errorMessage && (
              <div
                role="alert"
                className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm leading-5 text-destructive"
              >
                {errorMessage}
              </div>
            )}

            {successMessage && (
              <div
                role="status"
                className="rounded-md border border-primary/30 bg-primary/10 p-3 text-sm leading-5 text-primary"
              >
                {successMessage}
              </div>
            )}
          </div>

          <Button
            type="submit"
            disabled={loading}
            className="min-h-11 w-full text-sm"
          >
            {loading ? "Creating account..." : "Create account"}
          </Button>
        </form>

        <div className="mt-6 text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-foreground underline underline-offset-4 hover:text-primary"
          >
            Log in
          </Link>
        </div>
      </div>
    </AuthSplitShell>
  );
}
