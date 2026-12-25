import { Navigate } from "react-router-dom";
import { useAuth } from "@/shared/auth/AuthProvider";
import { AdminHome } from "./AdminHome";
import { ResidentHome } from "./ResidentHome";

export function HomePage() {
  const { session } = useAuth();
  const role = session?.user.role;

  // Security lands at /gate, not /home.
  if (role === "security") {
    return <Navigate to="/gate" replace />;
  }

  if (role === "admin") {
    return <AdminHome />;
  }

  return <ResidentHome />;
}
