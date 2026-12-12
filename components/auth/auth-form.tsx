"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type AuthFormProps = {
  mode: "login" | "register";
};

export default function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter();
  const isRegistration = mode === "register";
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      if (
        mode === "login" &&
        window.location.search.includes("error=confirmation")
      ) {
        setErrorMessage(
          "We couldn't confirm your email link. Please try registering again or request a new confirmation email."
        );
      }
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [mode]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    const normalizedEmail = email.trim();
    if (isRegistration && !fullName.trim()) {
      setErrorMessage("Enter your full name.");
      return;
    }
    if (!normalizedEmail) {
      setErrorMessage("Enter your email address.");
      return;
    }
    if (!password) {
      setErrorMessage("Enter your password.");
      return;
    }
    if (isRegistration && password !== confirmPassword) {
      setErrorMessage("The passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      if (isRegistration) {
        const { data, error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            data: { full_name: fullName.trim() },
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });

        if (error) {
          setErrorMessage(error.message);
          return;
        }

        if (!data.session) {
          setSuccessMessage(
            "Your account was created. Check your email and follow the confirmation link to finish signing in."
          );
          return;
        }

        setSuccessMessage("Your account is ready. Taking you to your profile…");
        router.replace("/profile");
        router.refresh();
        return;
      }

      const { error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      setSuccessMessage("You’re signed in. Taking you to your profile…");
      router.replace("/profile");
      router.refresh();
    } catch (error) {
      console.error(`FoodieGo ${mode} request failed.`, error);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "We couldn't complete your request. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const inputClass =
    "mt-2 w-full rounded-xl border border-orange-100 bg-white px-4 py-3 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-orange-400 focus:ring-4 focus:ring-orange-100";

  return (
    <main className="min-h-screen bg-[#fffaf3] px-5 py-10 text-[#29251f] sm:px-8 sm:py-14">
      <div className="mx-auto max-w-md">
        <header className="flex items-center justify-between gap-4">
          <Link href="/" className="text-2xl font-black tracking-tight">
            Foodie<span className="text-orange-500">Go.</span>
          </Link>
          <Link
            href="/#menu"
            className="text-sm font-bold text-stone-600 transition hover:text-orange-600"
          >
            Browse menu
          </Link>
        </header>

        <section className="mt-10 rounded-3xl border border-orange-100/80 bg-white p-6 shadow-sm sm:mt-14 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange-600">
            {isRegistration ? "Join FoodieGo" : "Welcome back"}
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-tight">
            {isRegistration ? "Create your account" : "Sign in"}
          </h1>
          <p className="mt-2 text-sm leading-6 text-stone-600">
            {isRegistration
              ? "Save your customer profile and get ready to order."
              : "Sign in to view your customer profile."}
          </p>

          <form onSubmit={submit} className="mt-7 space-y-5" noValidate>
            {isRegistration && (
              <div>
                <label htmlFor="full-name" className="text-sm font-bold">
                  Full name
                </label>
                <input
                  id="full-name"
                  name="name"
                  autoComplete="name"
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  className={inputClass}
                  required
                />
              </div>
            )}

            {!isRegistration && (
              <div className="text-right">
                <Link
                  href="/forgot-password"
                  className="text-sm font-bold text-orange-700 underline decoration-orange-200 underline-offset-4 hover:text-orange-800"
                >
                  Forgot password?
                </Link>
              </div>
            )}

            <div>
              <label htmlFor="email" className="text-sm font-bold">
                Email address
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={inputClass}
                required
              />
            </div>

            <div>
              <label htmlFor="password" className="text-sm font-bold">
                Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete={isRegistration ? "new-password" : "current-password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={inputClass}
                required
              />
            </div>

            {isRegistration && (
              <div>
                <label htmlFor="confirm-password" className="text-sm font-bold">
                  Confirm password
                </label>
                <input
                  id="confirm-password"
                  name="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  className={inputClass}
                  required
                />
              </div>
            )}

            {errorMessage && (
              <p
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 text-red-800"
              >
                {errorMessage}
              </p>
            )}
            {successMessage && (
              <p
                role="status"
                className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm leading-6 text-green-800"
              >
                {successMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-full bg-orange-500 px-6 py-3.5 font-bold text-white shadow-sm transition hover:bg-orange-600 disabled:cursor-wait disabled:opacity-60"
            >
              {submitting
                ? isRegistration
                  ? "Creating account…"
                  : "Signing in…"
                : isRegistration
                  ? "Create account"
                  : "Sign in"}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-stone-600">
            {isRegistration ? "Already have an account?" : "New to FoodieGo?"}{" "}
            <Link
              href={isRegistration ? "/login" : "/register"}
              className="font-bold text-orange-700 underline decoration-orange-200 underline-offset-4 hover:text-orange-800"
            >
              {isRegistration ? "Sign in" : "Create an account"}
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
