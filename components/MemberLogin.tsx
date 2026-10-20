"use client";

import { Check, Copy, KeyRound, UserPlus, X } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { changeUsername, createMember, resetPassword, setExpiry, type MemberState } from "@/app/admin/actions";
import { todayIST } from "@/lib/dates";
import { generatePassword, PASSWORD_MIN } from "@/lib/members";

function PasswordField({ id, label }: { id: string; label: string }) {
  const [value, setValue] = useState("");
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

/** The login details, ready to paste into WhatsApp. */
function ShareCard({ username, password, expires, onClose }: { username?: string; password?: string; expires?: string | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const site = typeof window === "undefined" ? "" : window.location.origin;
  const text = [
    `LuxBoom login`,
    site,
    username && `Username: ${username}`,
    password && `Temporary password: ${password}`,
    expires && `Access until: ${expires}`,
    password && `You'll set your own password when you first sign in.`,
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
          {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
          {copied ? "Copied" : "Copy login details"}
        </button>
        <button type="button" className="button" onClick={onClose}>
          Done
        </button>
      </div>
      <p className="admin-hint">Send this to them now. The password isn&apos;t shown again.</p>
    </div>
  );
}

function Message({ state }: { state: MemberState }) {
  if (!state || state.ok) return null;
  return (
    <p className="form-msg error" role="alert">
      {state.message}
    </p>
  );
}

export function AddMember({ demo }: { demo: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(createMember, null);
  const [shown, setShown] = useState<MemberState>(null);
  const [formKey, setFormKey] = useState(0);

  // On success, show the details to share and clear the form for the next person.
  useEffect(() => {
    if (state?.ok) {
      setShown(state);
      setFormKey((k) => k + 1);
    }
  }, [state]);

  if (!open && !shown) {
    return (
      <button type="button" className="button primary add-member" onClick={() => setOpen(true)} disabled={demo}>
        <UserPlus size={16} strokeWidth={1.75} aria-hidden="true" />
        Add member
      </button>
    );
  }

  return (
    <div className="member-box">
      <div className="member-box-head">
        <h3>Add member</h3>
        <button
          type="button"
          className="icon-button"
          aria-label="Close"
          onClick={() => {
            setOpen(false);
            setShown(null);
          }}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      {shown?.ok ? (
        <>
          <p className="form-msg">{shown.message}</p>
          <ShareCard username={shown.username} password={shown.password} expires={shown.expires} onClose={() => setShown(null)} />
        </>
      ) : (
        <form action={action} key={formKey} className="member-form">
          <div className="field">
            <label htmlFor="m-user">Username</label>
            <input
              id="m-user"
              name="username"
              type="text"
              required
              minLength={3}
              maxLength={20}
              pattern="[A-Za-z0-9._]{3,20}"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
            />
            <p className="field-hint">3–20 characters: letters, numbers, dots or underscores. Saved in lowercase.</p>
          </div>
          <PasswordField id="m-pass" label="Temporary password" />
          <ExpiryField id="m-exp" />
          <Message state={state} />
          <button type="submit" className="button primary" disabled={pending}>
            {pending ? "Creating…" : "Create login"}
          </button>
        </form>
      )}
    </div>
  );
}

/** Change a member's username or set a new password. */
type EditorProps = { id: string; username: string | null; expires: string | null; onClose: () => void };

export function LoginEditor({ id, username, expires, onClose }: EditorProps) {
  const [nameState, nameAction, namePending] = useActionState(changeUsername, null);
  const [expState, expAction, expPending] = useActionState(setExpiry, null);
  const [passState, passAction, passPending] = useActionState(resetPassword, null);
  const [shown, setShown] = useState<{ username?: string; password?: string } | null>(null);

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
            <input
              id={`u-${id}`}
              name="username"
              type="text"
              required
              minLength={3}
              maxLength={20}
              pattern="[A-Za-z0-9._]{3,20}"
              defaultValue={username ?? ""}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
            />
            <button type="submit" className="button" disabled={namePending}>
              {namePending ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
        {nameState && (
          <p className={nameState.ok ? "form-msg" : "form-msg error"} role={nameState.ok ? "status" : "alert"}>
            {nameState.message}
          </p>
        )}
      </form>

      <form action={expAction} className="member-form">
        <input type="hidden" name="id" value={id} />
        <ExpiryField id={`e-${id}`} value={expires} />
        <button type="submit" className="button" disabled={expPending}>
          {expPending ? "Saving…" : "Save expiry"}
        </button>
        {expState && (
          <p className={expState.ok ? "form-msg" : "form-msg error"} role={expState.ok ? "status" : "alert"}>
            {expState.message}
          </p>
        )}
      </form>

      {shown ? (
        <ShareCard username={shown.username} password={shown.password} onClose={() => setShown(null)} />
      ) : (
        <form action={passAction} className="member-form">
          <input type="hidden" name="id" value={id} />
          <PasswordField id={`p-${id}`} label="New temporary password" />
          <Message state={passState} />
          <button type="submit" className="button" disabled={passPending}>
            {passPending ? "Saving…" : "Set temporary password"}
          </button>
        </form>
      )}
    </div>
  );
}
