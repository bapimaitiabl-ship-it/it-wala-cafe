"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { request } from "@/lib/request";

export default function Login() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <form className="panel stack" onSubmit={async (event) => {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    try {
      await request("login", { ...form, username: form.username.trim().toLowerCase() });
      router.replace("/staff/dashboard");
      router.refresh();
    } catch (failure) { setError(failure.message); setBusy(false); }
  }}>
    <label>Username<input name="username" autoComplete="username" maxLength={32} required /></label>
    <label>Password<input name="password" type="password" autoComplete="current-password" maxLength={128} required /></label>
    <button disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
    {error && <p className="error" role="alert">{error}</p>}
  </form>;
}
