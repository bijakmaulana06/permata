"use client";

import { LoadError } from "@/components/dosen/load-error";

export default function ErrorPage(props: { error: unknown; retry: () => void }) {
  return <LoadError {...props} />;
}
