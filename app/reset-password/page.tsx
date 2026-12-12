"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [sessionValid, setSessionValid] = useState(false);

  useEffect(() => {
    let active = true;
    void createClient()
      .auth.getSession()
      .then(({ data, error }) => {
        if (!active) return;
        setCheckingSession(false);
        if (error || !data.session) {
          setErrorMessage(
            "This password reset session is invalid or has expired. Request a new reset link."
          );
          setSessionValid(false);
          return;
        }
        setSessionValid(true);
      })
      .catch(() => {
        if (!active) return;
        setCheckingSession(false);
        setErrorMessage("We couldn't verify this reset link. Request a new one.");
      });

    return () => {
      active = false;
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    if (!password) {
      setErrorMessage("Enter a new password.");
      return;
    }
    if (password.length < 6) {
      setErrorMessage("Your password must be at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage("The passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await createClient().auth.updateUser({ password });
      if (error) {
        setErrorMessage(error.message);
        return;
      }

      setSuccessMessage("Your password was changed successfully.");
      window.setTimeout(() => {
        router.replace("/login");
        router.refresh();
      }, 1200);
    } catch (error) {
      console.error("FoodieGo password update failed.", error);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "We couldn't update your password. Please try again."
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
            Set new password
          </h1>

          {checkingSession ? (
            <p role="status" className="mt-7 text-sm text-stone-600">
              Checking your reset link…
            </p>
          ) : sessionValid ? (
            <form onSubmit={submit} className="mt-7 space-y-5" noValidate>
              <div>
                <label htmlFor="new-password" className="text-sm font-bold">
                  New password
                </label>
                <input
                  id="new-password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className={inputClass}
                  required
                />
              </div>

              <div>
                <label htmlFor="confirm-new-password" className="text-sm font-bold">
                  Confirm new password
                </label>
                <input
                  id="confirm-new-password"
                  name="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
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
                {submitting ? "Saving…" : "Update password"}
              </button>
            </form>
          ) : (
            <div className="mt-7">
              {errorMessage && (
                <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 text-red-800">
                  {errorMessage}
                </p>
              )}
              <Link
                href="/forgot-password"
                className="mt-5 flex w-full justify-center rounded-full bg-orange-500 px-6 py-3.5 font-bold text-white transition hover:bg-orange-600"
              >
                Request another reset link
              </Link>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
