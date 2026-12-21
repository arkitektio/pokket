import { useActiveProfile } from "../arkitekt/hooks";

/**
 * Role gates, as orkestrator's `core/connection/roles`: what the signed-in
 * user may SEE, by their roles in the active organization (lok's
 * `mycontext.roles`, kept on the profile by `ProfileIdentitySync`).
 *
 * Cosmetic only: hiding a page is not protecting it, the server checks every
 * permission. This keeps the phone from offering dead ends.
 */
export type RoleRequirement = string | readonly string[];

/** The organization role that passes every requirement. */
export const ADMIN_ROLE = "admin";

/** Whether `have` meets `requirement`: none is always met, an admin meets every one, a list is any of them. */
export const satisfiesRoles = (have: readonly string[], requirement?: RoleRequirement): boolean => {
  if (requirement === undefined) return true;
  if (have.includes(ADMIN_ROLE)) return true;
  if (typeof requirement === "string") return have.includes(requirement);
  return requirement.some((role) => have.includes(role));
};

const NONE: readonly string[] = [];

/** Your roles in the organization you act in; none until lok has said. */
export const useRoles = (): readonly string[] => useActiveProfile()?.label.roles ?? NONE;

export const useIsAdmin = (): boolean => useRoles().includes(ADMIN_ROLE);
