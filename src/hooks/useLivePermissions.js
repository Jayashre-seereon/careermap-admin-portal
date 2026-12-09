import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useSessionStore } from "../store/sessionStore";
import { getMyStaff } from "../api/rolePermission";

const POLL_MS = 15000;

let inFlight = null;

// Fetch the staff's current role + permissions and apply them to the session.
const refreshAccess = () => {
  if (inFlight) return inFlight;
  inFlight = getMyStaff()
    .then((res) => {
      const staff = res?.staff;
      if (!staff) return;
      useSessionStore.getState().setAccess({
        role: staff.role || null,
        permissions: staff.role?.permissions || [],
      });
    })
    // Auth/network errors are already handled by the axios interceptor.
    .catch(() => {})
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
};

// Keeps a logged-in staff member's permissions in sync with what the admin has
// set, so sidebar items and page access update without logging in again.
// Re-checks on every page change, when the tab regains focus, and every 15s.
export default function useLivePermissions() {
  const loginType = useSessionStore((state) => state.loginType);
  const isAuthenticated = useSessionStore((state) => state.isAuthenticated);
  const { pathname } = useLocation();
  const active = loginType === "staff" && isAuthenticated;

  useEffect(() => {
    if (active) refreshAccess();
  }, [active, pathname]);

  useEffect(() => {
    if (!active) return undefined;

    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") refreshAccess();
    };

    const timer = setInterval(refreshIfVisible, POLL_MS);
    window.addEventListener("focus", refreshIfVisible);
    document.addEventListener("visibilitychange", refreshIfVisible);

    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refreshIfVisible);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [active]);
}
