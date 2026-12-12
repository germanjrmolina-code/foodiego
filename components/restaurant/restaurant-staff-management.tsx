"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import {
  addRestaurantStaffMember,
  removeRestaurantStaffMember,
  updateRestaurantStaffRole,
} from "@/app/restaurant/actions";
import type { Database } from "@/lib/database.types";

type StaffMember = Database["public"]["Functions"]["get_restaurant_staff"]["Returns"][number];

export default function RestaurantStaffManagement({
  restaurantId,
  currentUserId,
  canManageStaff,
  members,
}: {
  restaurantId: string;
  currentUserId: string;
  canManageStaff: boolean;
  members: StaffMember[];
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [newRole, setNewRole] = useState<"manager" | "staff">("staff");
  const [feedback, setFeedback] = useState("");
  const [feedbackKind, setFeedbackKind] = useState<"success" | "error">("success");
  const [isPending, startTransition] = useTransition();

  function showResult(result: { success: boolean; message: string }) {
    setFeedbackKind(result.success ? "success" : "error");
    setFeedback(result.message);
    if (result.success) router.refresh();
  }

  function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      try {
        const result = await addRestaurantStaffMember(restaurantId, formData);
        showResult(result);
        if (result.success) setEmail("");
      } catch (error) {
        console.error("Unable to add a restaurant staff member.", error);
        setFeedbackKind("error");
        setFeedback("The staff member could not be added.");
      }
    });
  }

  function changeRole(member: StaffMember, role: "manager" | "staff") {
    setFeedback("");
    startTransition(async () => {
      try {
        showResult(
          await updateRestaurantStaffRole(
            restaurantId,
            member.membership_id,
            role
          )
        );
      } catch (error) {
        console.error("Unable to update a restaurant staff role.", error);
        setFeedbackKind("error");
        setFeedback("The staff role could not be updated.");
      }
    });
  }

  function removeMember(member: StaffMember) {
    if (!window.confirm(`Remove ${member.email} from this restaurant?`)) return;
    setFeedback("");
    startTransition(async () => {
      try {
        showResult(
          await removeRestaurantStaffMember(
            restaurantId,
            member.membership_id
          )
        );
      } catch (error) {
        console.error("Unable to remove a restaurant staff member.", error);
        setFeedbackKind("error");
        setFeedback("The staff membership could not be removed.");
      }
    });
  }

  const inputClass =
    "w-full rounded-xl border border-orange-100 bg-white px-3 py-2.5 text-sm outline-none focus:border-orange-400 focus:ring-4 focus:ring-orange-100";
  const buttonClass =
    "rounded-full bg-orange-500 px-4 py-2 text-xs font-bold text-white transition hover:bg-orange-600 disabled:cursor-wait disabled:opacity-60";

  return (
    <div className="space-y-6">
      {feedback && (
        <p
          role={feedbackKind === "error" ? "alert" : "status"}
          className={`rounded-xl border p-3 text-sm ${
            feedbackKind === "success"
              ? "border-green-200 bg-green-50 text-green-800"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {feedback}
        </p>
      )}

      {canManageStaff ? (
        <form
          onSubmit={addMember}
          className="grid gap-3 rounded-3xl border border-orange-100 bg-[#fffaf3] p-5 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end"
        >
          <div>
            <label htmlFor="staff-email" className="text-sm font-bold">
              Registered email address
            </label>
            <input
              id="staff-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={`${inputClass} mt-2`}
              placeholder="name@example.com"
            />
          </div>
          <div>
            <label htmlFor="new-staff-role" className="text-sm font-bold">
              Role
            </label>
            <select
              id="new-staff-role"
              name="role"
              value={newRole}
              onChange={(event) =>
                setNewRole(event.target.value as "manager" | "staff")
              }
              className={`${inputClass} mt-2 sm:w-36`}
            >
              <option value="staff">Staff</option>
              <option value="manager">Manager</option>
            </select>
          </div>
          <button type="submit" disabled={isPending} className={buttonClass}>
            {isPending ? "Adding…" : "Add staff"}
          </button>
        </form>
      ) : (
        <p className="rounded-2xl bg-[#fffaf3] p-4 text-sm leading-6 text-stone-600">
          You can view this restaurant’s team. Only the restaurant owner can
          add members, change roles, or remove members.
        </p>
      )}

      <section className="rounded-3xl border border-orange-100 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-xl font-black">Restaurant team</h2>
        {!members.length ? (
          <p className="mt-4 text-sm text-stone-500">No staff memberships were found.</p>
        ) : (
          <ul className="mt-4 divide-y divide-orange-100">
            {members.map((member) => {
              const isOwnerMember = member.role === "owner";
              const isSelf = member.user_id === currentUserId;
              return (
                <li
                  key={member.membership_id}
                  className="flex flex-wrap items-center justify-between gap-4 py-4"
                >
                  <div className="min-w-0">
                    <p className="break-words font-bold">
                      {member.full_name || "Name not provided"}
                      {isSelf && (
                        <span className="ml-2 text-xs font-semibold text-stone-500">
                          (you)
                        </span>
                      )}
                    </p>
                    <p className="mt-1 break-all text-sm text-stone-500">
                      {member.email}
                    </p>
                    <p className="mt-1 text-xs text-stone-500">
                      Added{" "}
                      {new Date(member.created_at).toLocaleDateString("en-PH", {
                        timeZone: "Asia/Manila",
                      })}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {isOwnerMember ? (
                      <span className="rounded-full bg-orange-100 px-3 py-1.5 text-xs font-bold capitalize text-orange-800">
                        Owner
                      </span>
                    ) : canManageStaff ? (
                      <>
                        <select
                          aria-label={`Role for ${member.email}`}
                          value={member.role}
                          disabled={isPending}
                          onChange={(event) =>
                            changeRole(
                              member,
                              event.target.value as "manager" | "staff"
                            )
                          }
                          className="rounded-full border border-orange-200 bg-white px-3 py-2 text-xs font-bold capitalize text-orange-800"
                        >
                          <option value="staff">Staff</option>
                          <option value="manager">Manager</option>
                        </select>
                        <button
                          type="button"
                          disabled={isPending || isSelf}
                          onClick={() => removeMember(member)}
                          className="rounded-full border border-red-200 px-4 py-2 text-xs font-bold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                        >
                          Remove
                        </button>
                      </>
                    ) : (
                      <span className="rounded-full bg-stone-100 px-3 py-1.5 text-xs font-bold capitalize text-stone-700">
                        {member.role}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
