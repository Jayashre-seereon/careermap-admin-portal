import { useCallback, useMemo } from "react";
import { navSections, LEGACY_MODULES } from "../components/layout/navSections";
import { useSessionStore } from "../store/sessionStore";

// Every permission module, in sidebar order.
export const ALL_MODULES = Array.from(
  new Set(navSections.flatMap((section) => section.items.map((item) => item.module)).filter(Boolean))
);

// Module names with legacy names expanded to the current ones, de-duplicated.
// (Same rule as the backend's utils/moduleAccess.js.)
export const expandModules = (names = []) =>
  Array.from(new Set(names.flatMap((name) => LEGACY_MODULES[name] || [name])));

// Sidebar modules granted by a list of saved module names (legacy names expanded,
// names without a sidebar page dropped).
export const toSidebarModules = (names = []) =>
  expandModules(names).filter((name) => ALL_MODULES.includes(name));

// Every module a list of permission records grants (legacy names expanded).
const modulesOf = (permissions) =>
  expandModules((permissions || []).filter((p) => p?.canView !== false).map((p) => p.module));

// Every module a role grants.
export const getRoleModules = (role) => modulesOf(role?.permissions);

// Modules the logged-in user may give to others: null (no limit) for admins,
// the staff's own modules for staff. Re-renders the caller when the staff's
// permissions change.
export const useGrantableModules = () => {
  const key = useSessionStore((state) =>
    state.loginType === "staff" ? modulesOf(state.permissions).join("|") : "*"
  );
  return useMemo(() => {
    if (key === "*") return null;
    return key ? key.split("|") : [];
  }, [key]);
};

// Returns (modules) => whether the logged-in user may manage (e.g. delete)
// something that grants these modules: always for admins, for staff only
// when they have every one of them.
export const useCanManage = () => {
  const grantable = useGrantableModules();
  return useCallback(
    (modules = []) => !grantable || modules.every((m) => grantable.includes(m)),
    [grantable]
  );
};

export const NO_DELETE_TOOLTIP = "You can't delete this: it has access you don't have yourself.";
