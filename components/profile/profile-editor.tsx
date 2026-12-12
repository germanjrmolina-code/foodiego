"use client";

import { useState, useTransition, type FormEvent } from "react";
import { updateCustomerProfile } from "@/app/profile/actions";

export default function ProfileEditor({
  email,
  fullName,
  phone,
}: {
  email: string;
  fullName: string;
  phone: string;
}) {
  const [name, setName] = useState(fullName);
  const [phoneNumber, setPhoneNumber] = useState(phone);
  const [message, setMessage] = useState("");
  const [messageKind, setMessageKind] = useState<"success" | "error">("success");
  const [isPending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    const formData = new FormData(event.currentTarget);

    startTransition(async () => {
      const result = await updateCustomerProfile(formData);
      setMessageKind(result.success ? "success" : "error");
      setMessage(result.message);
    });
  }

  const inputClass =
    "mt-2 w-full rounded-xl border border-orange-100 bg-white px-4 py-3 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-orange-400 focus:ring-4 focus:ring-orange-100";

  return (
    <form onSubmit={submit} className="mt-7" noValidate>
      {message && (
        <p
          role={messageKind === "error" ? "alert" : "status"}
          className={`mb-5 rounded-xl border p-4 text-sm leading-6 ${
            messageKind === "success"
              ? "border-green-200 bg-green-50 text-green-800"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {message}
        </p>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="full_name" className="text-sm font-bold">
            Full name
          </label>
          <input
            id="full_name"
            name="full_name"
            autoComplete="name"
            required
            maxLength={160}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="phone" className="text-sm font-bold">
            Phone number
          </label>
          <input
            id="phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            required
            maxLength={32}
            value={phoneNumber}
            onChange={(event) => setPhoneNumber(event.target.value)}
            className={inputClass}
            placeholder="+63 900 000 0000"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="text-sm font-bold text-stone-500">Email</label>
          <p className="mt-2 break-all rounded-xl bg-[#fffaf3] px-4 py-3 font-bold text-stone-700">
            {email || "Not available"}
          </p>
        </div>
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="mt-6 w-full rounded-full bg-orange-500 px-6 py-3.5 font-bold text-white shadow-sm transition hover:bg-orange-600 disabled:cursor-wait disabled:opacity-60 sm:w-auto"
      >
        {isPending ? "Saving…" : "Save profile"}
      </button>
    </form>
  );
}
