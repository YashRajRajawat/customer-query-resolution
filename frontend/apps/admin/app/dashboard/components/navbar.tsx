"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { adminRequest } from "../../api";

export default function Navbar() {
  const [canRegister, setCanRegister] = useState(false);
  useEffect(() => {
    adminRequest("permissions").then(response => response.json())
      .then(data => setCanRegister(data.register === true)).catch(() => setCanRegister(false));
  }, []);
  async function logout() {
    try {
      await adminRequest("logout", {});
      window.location.replace("/login");
    } catch {
      alert("Logout failed. Please retry.");
    }
  }
  return (
    <nav className="fixed top-0 w-full bg-white border-b px-6 py-4 flex gap-6">
      <Link href="/dashboard" className="font-bold mr-auto">Dashboard</Link>
      {canRegister && <Link href="/register">Add admin</Link>}
      <button onClick={logout}>Logout</button>
    </nav>
  );
}
