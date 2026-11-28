"use client";

import { useCallback, useState } from "react";
import { AccessNotice } from "@/components/AccessNotice";

/** On the sign-in page after an expired member was signed out: the pop-up, once, closable. */
export function EndedNotice({ date }: { date: string }) {
  const [open, setOpen] = useState(true);
  const close = useCallback(() => {
    setOpen(false);
    // Not shown again on a refresh.
    window.history.replaceState(null, "", "/login");
  }, []);
  return open ? <AccessNotice kind="ended" date={date} onClose={close} /> : null;
}
