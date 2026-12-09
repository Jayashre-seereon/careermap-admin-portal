import { useSessionStore } from "../store/sessionStore";
import UnauthorizedPage from "./UnauthorizedPage";

export default function PermissionRoute({
  module,
  action = "canView",
  children,
}) {
  const loginType = useSessionStore((state) => state.loginType);
  // Selecting the result (not the function) re-renders this guard as soon as
  // the staff's permissions change, e.g. after an admin edits their role.
  const allowed = useSessionStore((state) => state.hasPermission(module, action));

  if (loginType === "admin") {
    return children;
  }

  if (!allowed) {
    return <UnauthorizedPage />;
  }

  return children;
}