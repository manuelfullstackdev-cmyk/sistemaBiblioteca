import { CAPABILITIES, ROLES } from './constants';
import type { AppState, CapabilityKey, RoleId } from './types';

export { CAPABILITIES, ROLES };

export function can(
  matrix: AppState['rbacMatrix'],
  role: RoleId,
  capability: CapabilityKey,
): boolean {
  return matrix[role]?.[capability] ?? false;
}

export function allowedModules(matrix: AppState['rbacMatrix'], role: RoleId): CapabilityKey[] {
  return CAPABILITIES.filter((capability) => can(matrix, role, capability.key)).map((entry) => entry.key);
}
