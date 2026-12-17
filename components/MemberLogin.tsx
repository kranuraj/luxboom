"use client";

import { Check, Copy, KeyRound, X } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { changeUsername, createMember, resetDevices, resetPassword, setExpiry, type MemberState } from "@/app/admin/actions";
import { useModalFocus } from "@/lib/use-modal-focus";
import { todayIST } from "@/lib/dates";
import { generatePassword, PASSWORD_MIN } from "@/lib/members";

function UsernameField({ id, value }: { id: string; value?: string | null }) {
  return (
    <input
      id={id}
      name="username"
      type="text"
      required
      minLength={2}
      maxLength={40}
      pattern="@?[A-Za-z0-9._\-]{2,40}"
      defaultValue={value ?? ""}
      autoComplete="off"
      autoCapitalize="none"
      spellCheck={false}
    />
  );
}

function PasswordField({ id, label, initial = "" }: { id: string; label: string; initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="input-row">
        <input
          id={id}
          name="password"
          type="text"
          required
          minLength={PASSWORD_MIN}
          maxLength={72}
          autoComplete="new-password"
          spellCheck={false}
          autoCapitalize="none"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <button type="button" className="button" onClick={() => setValue(generatePassword())}>
          Generate
        </button>
      </div>
    </div>
  );
}

function ExpiryField({ id, value }: { id: string; value?: string | null }) {
  return (
    <div className="field">
      <label htmlFor={id}>Expiry date (optional)</label>
      <input id={id} name="expires" type="date" min={todayIST()} defaultValue={value ?? ""} />
      <p className="field-hint">Last day of access. Leave empty to keep access until you change it.</p>
    </div>
  );
}

/** The login details with a one-tap copy, ready to paste into WhatsApp. */
function ShareCard({ username, password, expires, onDone }: { username?: string; password?: string; expires?: string | null; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const site = typeof window === "undefined" ? "" : window.location.origin;
  const text = [
    `LuxBoom login`,
    site,
    username && `Username: ${username}`,
    password && `Temporary password: ${password}`,
    expires && `Access until: ${new Date(`${expires}T00:00:00+05:30`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}`,
    password && `You'll choose your own password when you first sign in.`,
  ]
    .filter(Boolean)
    .join("\n");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="share-card" role="status">
      <pre>{text}</pre>
      <div className="share-actions">
        <button type="button" className="button primary" onClick={copy}>
          {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          {copied ? "Copied" : "Copy login details"}
        </button>
        <button type="button" className="button" onClick={onDone}>
          Done
        </button>
      </div>
      <p className="admin-hint">Send this to them now. The password isn&apos;t shown again.</p>
    </div>
  );
}

function Result({ state }: { state: MemberState }) {
  if (!state) return null;
  return (
    <p className={state.ok ? "form-msg" : "form-msg error"} role={state.ok ? "status" : "alert"}>
      {state.message}
    </p>
  );
}

/** Add member, in a panel that slides in from the right (full screen on phones). */
export function AddMemberDrawer({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => Promise<void> }) {
  const [state, action, pending] = useActionState(createMember, null);
  const [shown, setShown] = useState<MemberState>(null);
  const [formKey, setFormKey] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  // Tab stays inside the drawer; closing it returns focus to "Add member".
  useModalFocus(open, panel);

  useEffect(() => {
    if (state?.ok) {
      setShown(state);
      setFormKey((k) => k + 1);
      void onCreated();
    }
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => {
    setShown(null);
    onClose();
  };

  // Escape closes; the page behind doesn't scroll while the drawer is open.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    panel.current?.querySelector<HTMLInputElement>("input")?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="drawer" data-open={open} aria-hidden={!open} inert={!open}>
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Escape closes it; a click on the backdrop is a mouse shortcut */}
      <div className="drawer-scrim" onClick={close} />
      <div className="drawer-panel" role="dialog" aria-modal="true" aria-labelledby="add-member-title" ref={panel}>
        <div className="drawer-head">
          <h2 id="add-member-title">{shown?.ok ? "Login created" : "Add member"}</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={close}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        {open &&
          (shown?.ok ? (
            <>
              <p className="form-msg">{shown.message}</p>
              <ShareCard username={shown.username} password={shown.password} expires={shown.expires} onDone={close} />
              <button type="button" className="text-link" onClick={() => setShown(null)}>
                Add another member
              </button>
            </>
          ) : (
            <form action={action} key={formKey} className="member-form">
              <div className="field">
                <label htmlFor="m-user">Username</label>
                <UsernameField id="m-user" />
                <p className="field-hint">What they type to sign in.</p>
              </div>
              <PasswordField id="m-pass" label="Temporary password" initial={generatePassword()} />
              <ExpiryField id="m-exp" />
              {state && !state.ok && <Result state={state} />}
              <button type="submit" className="button primary" disabled={pending}>
                {pending ? "Creating…" : "Create login"}
              </button>
            </form>
          ))}
      </div>
    </div>
  );
}

type EditorProps = { id: string; username: string | null; expires: string | null; onChanged: () => Promise<void>; onClose: () => void };

/** Change a member's username or expiry, or give them a new temporary password. */
export function LoginEditor({ id, username, expires, onChanged, onClose }: EditorProps) {
  const [nameState, nameAction, namePending] = useActionState(changeUsername, null);
  const [expState, expAction, expPending] = useActionState(setExpiry, null);
  const [passState, passAction, passPending] = useActionState(resetPassword, null);
  const [devState, devAction, devPending] = useActionState(resetDevices, null);
  const [shown, setShown] = useState<{ username?: string; password?: string } | null>(null);

  useEffect(() => {
    if (nameState?.ok || expState?.ok) void onChanged();
  }, [nameState, expState]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (passState?.ok) setShown({ username: nameState?.username ?? username ?? undefined, password: passState.password });
  }, [passState]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="member-box login-editor">
      <div className="member-box-head">
        <h3>
          <KeyRound size={15} strokeWidth={1.75} aria-hidden="true" /> Login
        </h3>
        <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <form action={nameAction} className="member-form">
        <input type="hidden" name="id" value={id} />
        <div className="field">
          <label htmlFor={`u-${id}`}>Username</label>
          <div className="input-row">
            <UsernameField id={`u-${id}`} value={username} />
            <button type="submit" className="button" disabled={namePending}>
              {namePending ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
        <Result state={nameState} />
      </form>

      <form action={expAction} className="member-form">
        <input type="hidden" name="id" value={id} />
        <ExpiryField id={`e-${id}`} value={expires} />
        <button type="submit" className="button" disabled={expPending}>
          {expPending ? "Saving…" : "Save expiry"}
        </button>
        <Result state={expState} />
      </form>

      {shown ? (
        <ShareCard username={shown.username} password={shown.password} onDone={() => setShown(null)} />
      ) : (
        <form action={passAction} className="member-form">
          <input type="hidden" name="id" value={id} />
          <PasswordField id={`p-${id}`} label="New temporary password" />
          {passState && !passState.ok && <Result state={passState} />}
          <button type="submit" className="button" disabled={passPending}>
            {passPending ? "Saving…" : "Set temporary password"}
          </button>
        </form>
      )}

      <form action={devAction} className="member-form">
        <input type="hidden" name="id" value={id} />
        <p className="quiet">Members can use 2 devices, both signed in at once. Clear them to let this member switch phone or computer.</p>
        <button type="submit" className="button" disabled={devPending}>
          {devPending ? "Clearing…" : "Clear devices"}
        </button>
        <Result state={devState} />
      </form>
    </div>
  );
}
