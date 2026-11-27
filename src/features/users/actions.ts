"use server";

import { apiSend } from "@/lib/api";
import type { MutationResult } from "@/lib/mutation";
import { runMutation } from "@/lib/run-mutation";

import { USERS_PATH } from "./constants";
import type { User, UserInput } from "./types";

// Server Actions are public endpoints: the backend authenticates the forwarded
// cookie, checks users:manage and
// validates every field. Bodies are rebuilt field by field because the
// backend rejects unknown properties.

const OPTIONS = {
  returnTo: USERS_PATH,
  forbiddenMessage: "You don't have permission to manage users.",
};

const describe = (saved: User) => `User ${saved.name}`;

/** After the user is saved: create their cash account, or take over an
 * unassigned one. A failure here is reported, the user itself stays saved. */
async function giveCashAccount(
  userId: string,
  collectCash: UserInput["collectCash"],
  saved: MutationResult,
): Promise<MutationResult> {
  if (!collectCash || !saved.ok) return saved;
  const request =
    collectCash.mode === "new"
      ? apiSend("POST", "/accounts", {
          name: collectCash.name.trim(),
          type: "cash",
          holderUserId: userId,
        })
      : apiSend(
          "PATCH",
          `/accounts/${encodeURIComponent(collectCash.accountId)}/holder`,
          { holderUserId: userId },
        );
  const result = await runMutation(request, OPTIONS);
  if (result.ok) return saved;
  return {
    ok: false,
    messages: result.messages.map(
      (m) => `User saved, but the cash account failed: ${m}`,
    ),
    status: result.status,
  };
}

export async function createUser(input: UserInput): Promise<MutationResult> {
  const saved = await runMutation(
    apiSend<User>("POST", "/users", {
      name: input.name.trim(),
      email: input.email.trim(),
      password: input.password,
      roleId: input.roleId,
      allowedCashAccountIds: input.allowedCashAccountIds,
      allowedLocationIds: input.allowedLocationIds,
    }),
    {
      ...OPTIONS,
      successMessage: (u) => `${describe(u)} added`,
      getId: (user) => user.id,
    },
  );
  return saved.ok && saved.id
    ? giveCashAccount(saved.id, input.collectCash, saved)
    : saved;
}

export async function updateUser(
  user: User,
  input: UserInput,
): Promise<MutationResult> {
  const saved = await runMutation(
    apiSend<User>("PATCH", `/users/${encodeURIComponent(user.id)}`, {
      name: input.name.trim(),
      email: input.email.trim(),
      roleId: input.roleId,
      allowedCashAccountIds: input.allowedCashAccountIds,
      allowedLocationIds: input.allowedLocationIds,
    }),
    { ...OPTIONS, successMessage: (u) => `${describe(u)} updated` },
  );
  return giveCashAccount(user.id, input.collectCash, saved);
}

export async function deactivateUser(id: string): Promise<MutationResult> {
  return runMutation(
    apiSend<User>("POST", `/users/${encodeURIComponent(id)}/deactivate`),
    { ...OPTIONS, successMessage: (u) => `${describe(u)} deactivated` },
  );
}

export async function reactivateUser(id: string): Promise<MutationResult> {
  return runMutation(
    apiSend<User>("PATCH", `/users/${encodeURIComponent(id)}`, {
      status: "active",
    }),
    { ...OPTIONS, successMessage: (u) => `${describe(u)} reactivated` },
  );
}

/** Sets a temporary password; the user must change it at their next login. */
export async function resetUserPassword(
  id: string,
  password: string,
): Promise<MutationResult> {
  return runMutation(
    apiSend("POST", `/users/${encodeURIComponent(id)}/reset-password`, {
      password,
    }),
    {
      ...OPTIONS,
      successMessage: () =>
        "Password reset. They must change it when they next sign in.",
    },
  );
}

export async function deleteUser(id: string): Promise<MutationResult> {
  return runMutation(
    apiSend("DELETE", `/users/${encodeURIComponent(id)}`),
    OPTIONS,
  );
}
