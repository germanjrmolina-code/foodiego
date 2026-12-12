"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      if (window.location.search.includes("error=invalid-link")) {
        setErrorMessage(
          "This password reset link is invalid or has expired. Request a new reset email."
        );
      }
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    const normalizedEmail = email.trim();
    if (!normalizedEmail) {
      setErrorMessage("Enter your registered email address.");
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await createClient().auth.resetPasswordForEmail(normalizedEmail, {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
      });

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      setSuccessMessage(
        "If an account exists for this email, a password reset link has been sent."
      );
    } catch (error) {
      console.error("FoodieGo password reset request failed.", error);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "We couldn't send the reset email. Please try again."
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
          <Link href="/login" className="text-sm font-bold text-stone-600 transition hover:text-orange-600">
            Back to login
          </Link>
        </header>

        <section className="mt-10 rounded-3xl border border-orange-100/80 bg-white p-6 shadow-sm sm:mt-14 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange-600">
            Account recovery
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-tight">
            Forgot password
          </h1>
          <p className="mt-2 text-sm leading-6 text-stone-600">
            Enter your registered email address and we’ll send you a secure password reset link.
          </p>

          <form onSubmit={submit} className="mt-7 space-y-5" noValidate>
            <div>
              <label htmlFor="reset-email" className="text-sm font-bold">
                Email address
              </label>
              <input
                id="reset-email"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={inputClass}
                required
              />
            </div>

            {errorMessage && (
              <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 text-red-800">
                {errorMessage}
              </p>
            )}
            {successMessage && (
              <p role="status" className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm leading-6 text-green-800">
                {successMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-full bg-orange-500 px-6 py-3.5 font-bold text-white shadow-sm transition hover:bg-orange-600 disabled:cursor-wait disabled:opacity-60"
            >
              {submitting ? "Sending…" : "Send reset link"}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-stone-600">
            Remembered your password?{" "}
            <Link href="/login" className="font-bold text-orange-700 underline decoration-orange-200 underline-offset-4 hover:text-orange-800">
              Sign in
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
