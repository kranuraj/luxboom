import { AdminApp } from "@/components/AdminApp";
import { isDemo } from "@/lib/config";

export const metadata = { title: "Admin · LuxBoom" };

// A light shell: the data loads in the browser. The middleware checks the database on every
// visit and only lets admins in; the database's own rules only give admins everyone's rows.
export default function AdminPage() {
  return <AdminApp demo={isDemo} />;
}
