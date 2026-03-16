"use client";
import { signOut } from "next-auth/react";

export default function AdminLogoutButton() {
    const handleLogout = async () => {
      await signOut({ callbackUrl: "/admin/login" });
    };
    return (
      <button className="text-red-600 hover:underline" onClick={handleLogout}>
        Вийти
      </button>
    );
  }