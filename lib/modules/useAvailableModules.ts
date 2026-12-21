import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { useArkitektStore } from "../arkitekt/hooks";
import { ServiceHealthStatus } from "../arkitekt/types";
import { MODULE_CATALOG as MODULES, ModuleDecl } from "./catalog";
import { isModuleOn, sortByOrder, useModuleOrder } from "./order";
import { satisfiesRoles, useRoles } from "../lok/roles";

export type ModuleAvailability = "ready" | "checking" | "invalid";

export type AvailableModule = ModuleDecl & {
  status: ModuleAvailability;
  /** Turned on in Settings (everything is, unless turned off there). */
  on: boolean;
};

const availabilityOf = (status: ServiceHealthStatus | undefined): ModuleAvailability =>
  status === "ready" ? "ready" : status === "checking" ? "checking" : "invalid";

/**
 * The modules this organization has, in your order (`./order`), else in
 * rail order — as orkestrator's rail:
 * a service module is hidden unless its service is in the fakts, and shown
 * greyed (but still reachable, to say what is wrong) when it is not healthy.
 * Device modules are always there.
 *
 * A module you turned off in Settings is left out too, from Home's pager,
 * its grid, the dock's places and search; its pages still open when linked
 * to. Settings' own list asks for them with `includeOff`, to turn them back on.
 */
export const useAvailableModules = ({ includeOff = false }: { includeOff?: boolean } = {}): AvailableModule[] => {
  // Keys and statuses only, compared shallowly, so health polling that
  // changes nothing does not redraw the sidebar.
  const statuses = useArkitektStore(
    useShallow((state) =>
      MODULES.map((module) => {
        if (!module.serviceKey) return "local";
        const service = state.serviceStates[module.serviceKey];
        if (!service?.configured) return "hidden";
        return availabilityOf(service.status);
      }),
    ),
  );

  const order = useModuleOrder((state) => state.order);
  const off = useModuleOrder((state) => state.off);
  // A link for a role you do not hold is left out (Team's admin pages).
  const roles = useRoles();

  return useMemo(
    () =>
      sortByOrder(
        MODULES.flatMap((module, index) => {
          const status = statuses[index];
          if (status === "hidden") return [];
          const on = isModuleOn(module.key, off);
          if (!on && !includeOff) return [];
          const navLinks = module.navLinks.filter((link) => satisfiesRoles(roles, link.roles));
          return [{ ...module, navLinks, on, status: status === "local" ? "ready" : status } as AvailableModule];
        }),
        order,
      ),
    [statuses, order, off, includeOff, roles],
  );
};
