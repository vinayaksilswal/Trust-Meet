import type { Metadata } from "next";
import { AdminPortal } from "@/components/admin";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

export default function AdminPage() {
  return <AdminPortal />;
}
