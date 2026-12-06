import { AdminScreeners } from "@/components/AdminScreeners";
import { isDemo } from "@/lib/config";

export const metadata = { title: "Screeners · Admin · LuxBoom" };

// Admins only (the middleware checks, and the database only gives admins these rows).
export default function ScreenersPage() {
  return <AdminScreeners demo={isDemo} />;
}
