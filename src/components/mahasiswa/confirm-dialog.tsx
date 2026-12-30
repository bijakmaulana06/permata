"use client";

import { Dialog } from "radix-ui";
import { useState, type ReactNode } from "react";

/** Konfirmasi untuk tindakan yang mengunci data. */
export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel,
  onConfirm,
}: {
  trigger: ReactNode;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Dialog.Root open={isOpen} onOpenChange={setIsOpen}>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/50" />
        <Dialog.Content className="fixed inset-x-4 bottom-[calc(1rem+var(--demo-bar,0px))] z-50 mx-auto max-w-lg rounded-xl bg-surface p-6 sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2">
          <Dialog.Title className="text-2xl font-bold tracking-tight text-balance">{title}</Dialog.Title>
          <Dialog.Description className="mt-3 text-ink-soft">{description}</Dialog.Description>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              className="button-primary"
              onClick={() => {
                setIsOpen(false);
                onConfirm();
              }}
            >
              {confirmLabel}
            </button>
            <Dialog.Close className="button-secondary">Batal</Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
