'use client';

import { useRouter } from 'next/navigation';
import Link from "next/link";

import { useState } from "react";

export default function Login() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [formData, setFormData] = useState({
    email: "",
    password: ""
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(formData)
      });

      if (res.status === 429) {
        setError("Too many attempts. Wait one minute before signing in again.");
        return;
      }
      if (res.status === 401) {
        setError("Check your email and password.");
        return;
      }

      if (res.ok) {
        router.replace("/dashboard");
      } else {
        setError("Sign-in is unavailable. Please try again in a minute.");
      }
    } catch {
      setError("Connection interrupted. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100">
      <div className="w-full max-w-md bg-white p-8 rounded-2xl shadow-lg">

        <h2 className="text-2xl font-bold text-center mb-6">
          Admin Login
        </h2>

        <form onSubmit={handleSubmit} className="space-y-5">

          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
              Email
            </label>
            <input
              name="email"
              id="email" autoComplete="username" required
              type="email"
              value={formData.email}
              onChange={handleChange}
              placeholder="Enter your email"
              className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1">
              Password
            </label>
            <input
              name="password"
              id="password" autoComplete="current-password" required
              type="password"
              value={formData.password}
              onChange={handleChange}
              placeholder="Enter your password"
              className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <button disabled={busy}
            type="submit"
            className="w-full bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 transition duration-200"
          >
            {busy ? "Signing in…" : "Sign in"}
          </button>

        </form>
        <div className="border-t border-gray-200 mt-6 pt-5 text-center">
          <Link href="/demo" className="font-semibold text-blue-700 hover:underline">Try the interactive demo →</Link>
          <p className="mt-1 text-sm text-gray-600">Sample tickets only. No account needed.</p>
        </div>
      </div>
    </div>
  );
}
