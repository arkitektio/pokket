import { describe, expect, it } from '@jest/globals';
import { MODULE_CATALOG } from '../../modules/catalog';
import { isDetailPath } from '../../search/scope';
import { ADMIN_ROLE, satisfiesRoles } from '../roles';

describe('role gates', () => {
  it('lets anyone through without a requirement, and an admin through every one', () => {
    expect(satisfiesRoles([], undefined)).toBe(true);
    expect(satisfiesRoles([], ADMIN_ROLE)).toBe(false);
    expect(satisfiesRoles([ADMIN_ROLE], 'approver')).toBe(true);
    expect(satisfiesRoles(['editor'], ['approver', 'editor'])).toBe(true);
    expect(satisfiesRoles(['viewer'], ['approver', 'editor'])).toBe(false);
  });

  it("keeps Team's admin pages from who is not an admin", () => {
    const team = MODULE_CATALOG.find((module) => module.key === 'team');
    const shown = (roles: string[]) => team?.navLinks.filter((link) => satisfiesRoles(roles, link.roles)).map((link) => link.route) ?? [];
    expect(shown(['viewer'])).toEqual(['/team', '/team/collaborations', '/team/mandates', '/team/bugreports']);
    expect(shown([ADMIN_ROLE])).toContain('/team/devices');
  });

  it("treats one thing's Team page as a detail page, and its lists as lists", () => {
    expect(isDetailPath('/team/members/12')).toBe(true);
    expect(isDetailPath('/team/bugreports/3')).toBe(true);
    expect(isDetailPath('/team/users')).toBe(false);
    expect(isDetailPath('/team')).toBe(false);
  });
});
