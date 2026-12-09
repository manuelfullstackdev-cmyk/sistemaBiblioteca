import { SCHEMA_VERSION } from '../domain/constants';
import type { AppState } from '../domain/types';
import data from './mock/seed.json';

/**
 * Demo data lives in src/data/mock/seed.json (content separated from markup).
 * A deep clone keeps the returned state independent from the module singleton.
 */
export function createSeedState(): AppState {
  const state = JSON.parse(JSON.stringify(data)) as AppState;
  state.version = SCHEMA_VERSION;
  return state;
}
