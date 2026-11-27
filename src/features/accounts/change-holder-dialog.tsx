"use client";

import { Loader2 } from "lucide-react";
import { useState, useTransition } from "react";

import { FormErrorSummary } from "@/components/master/form-error-summary";
import { SearchableSelect } from "@/components/shared/searchable-select";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { changeAccountHolder } from "./actions";
import type { Account } from "./types";

interface ChangeHolderDialogProps {
  account: Account | null;
  /** Active users only. */
  users: { id: string; name: string }[];
  onClose: () => void;
}

/** Moves a cash account to another user. The backend refuses with a message
 * (balance not zero, handover pending) which is shown here. */
export function ChangeHolderDialog({
  account,
  users,
  onClose,
}: ChangeHolderDialogProps) {
  const [holderId, setHolderId] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();

  function close() {
    setHolderId(null);
    setErrors([]);
    onClose();
  }

  function submit() {
    if (!account || pending) return;
    startTransition(async () => {
      const result = await changeAccountHolder(account.id, holderId);
      if (!result) return; // redirected to /login
      if (result.ok) close();
      else setErrors(result.messages);
    });
  }

  return (
    <Dialog
      open={account !== null}
      onOpenChange={(open) => {
        if (!open && !pending) close();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change holder</DialogTitle>
          <DialogDescription>
            {account
              ? `${account.code} ${account.name} — currently ${account.holderName ?? "unassigned"}. The balance must be zero and no handover pending.`
              : null}
          </DialogDescription>
        </DialogHeader>
        <FormErrorSummary messages={errors} />
        <SearchableSelect
          value={holderId}
          onChange={setHolderId}
          options={users
            .filter((user) => user.id !== account?.holderUserId)
            .map((user) => ({ value: user.id, label: user.name }))}
          placeholder="Select new holder"
          clearLabel="No holder"
          emptyText="No active users"
          disabled={pending}
        />
        <DialogFooter>
          <Button variant="outline" onClick={close} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Change holder
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
