import { useAuth } from "../context/AuthContext.js";
import RequesterDashboard from "./RequesterDashboard.js";
import StaffDashboard from "./StaffDashboard.js";

export default function Dashboard() {
  const { user } = useAuth();
  if (!user) return null;
  if (user.role === "REQUESTER") {
    return <RequesterDashboard />;
  }
  return <StaffDashboard />;
}
