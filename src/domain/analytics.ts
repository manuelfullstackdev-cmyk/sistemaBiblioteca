import { isHoldQueued, ITEM_STATUS, PATRON_STATUS } from './constants';
import { daysBetween, todayIso } from './dates';
import type { AppState, BranchCode, Loan, MaterialType, PatronGroup } from './types';

export interface OperationalKpis {
  activeLoans: number;
  availableItems: number;
  holdsQueue: number;
  blockedPatrons: number;
  overdueLoans: number;
  finesOutstanding: number;
  catalogRecords: number;
  digitalObjects: number;
}

export function scopedItems(state: AppState) {
  return state.activeBranch === 'ALL'
    ? state.items
    : state.items.filter((item) => item.holdingBranchId === state.activeBranch);
}

export function scopedPatrons(state: AppState) {
  return state.activeBranch === 'ALL'
    ? state.patrons
    : state.patrons.filter((patron) => patron.branch === state.activeBranch);
}

export function operationalKpis(state: AppState, today = todayIso()): OperationalKpis {
  const items = scopedItems(state);
  const patrons = scopedPatrons(state);
  const activeLoans = state.loans.filter((loan) => loan.checkinDate === null);
  return {
    activeLoans: activeLoans.length,
    availableItems: items.filter((item) => item.status === ITEM_STATUS.Disponible).length,
    holdsQueue: state.holds.filter((hold) => isHoldQueued(hold.status)).length,
    blockedPatrons: patrons.filter(
      (patron) => patron.status === PATRON_STATUS.Bloqueado || patron.fines > 0,
    ).length,
    overdueLoans: activeLoans.filter((loan) => daysBetween(loan.dueDate, today) > 0).length,
    finesOutstanding: Math.round(patrons.reduce((sum, patron) => sum + patron.fines, 0) * 100) / 100,
    catalogRecords: state.bibRecords.length,
    digitalObjects: state.digitalObjects.length,
  };
}

export interface BranchUsage {
  branch: BranchCode;
  loans: number;
  items: number;
  patrons: number;
}

export function usageByBranch(state: AppState): BranchUsage[] {
  const codes: BranchCode[] = ['CEN', 'CIE', 'SAL', 'HEM'];
  return codes.map((branch) => ({
    branch,
    loans: state.loans.filter((loan) => loan.checkoutBranchId === branch).length,
    items: state.items.filter((item) => item.holdingBranchId === branch).length,
    patrons: state.patrons.filter((patron) => patron.branch === branch).length,
  }));
}

export function collectionByMaterial(state: AppState): Array<{ material: MaterialType; count: number }> {
  const counts = new Map<MaterialType, number>();
  for (const item of state.items) counts.set(item.itemType, (counts.get(item.itemType) ?? 0) + 1);
  return [...counts.entries()]
    .map(([material, count]) => ({ material, count }))
    .sort((a, b) => b.count - a.count);
}

export function overdueByGroup(state: AppState, today = todayIso()): Array<{ group: PatronGroup; count: number }> {
  const result = new Map<PatronGroup, number>();
  for (const loan of state.loans) {
    if (loan.checkinDate !== null || daysBetween(loan.dueDate, today) <= 0) continue;
    const patron = state.patrons.find((entry) => entry.id === loan.patronId);
    if (!patron) continue;
    result.set(patron.group, (result.get(patron.group) ?? 0) + 1);
  }
  return [...result.entries()].map(([group, count]) => ({ group, count }));
}

export interface TrendPoint {
  month: string;
  physical: number;
  electronic: number;
  total: number;
}

export function circulationTrend(state: AppState): TrendPoint[] {
  return state.analytics.map((point) => ({
    ...point,
    total: point.physical + point.electronic,
  }));
}

export function totalCirculation(state: AppState): number {
  return state.loans.length;
}

export function averageLoanDays(loans: readonly Loan[]): number {
  const closed = loans.filter((loan) => loan.checkinDate !== null);
  if (closed.length === 0) return 0;
  const total = closed.reduce((sum, loan) => {
    const start = new Date(loan.checkoutDate).getTime();
    const end = new Date(loan.checkinDate as string).getTime();
    return sum + Math.max(0, (end - start) / 86_400_000);
  }, 0);
  return Math.round((total / closed.length) * 10) / 10;
}

export function circulationCsv(state: AppState): string {
  const header = 'prestamo,ejemplar,usuario,sede,fecha_prestamo,vencimiento,devolucion,renovaciones,multa';
  const rows = state.loans.map((loan) =>
    [
      loan.id,
      loan.itemId,
      loan.patronId,
      loan.checkoutBranchId,
      loan.checkoutDate,
      loan.dueDate,
      loan.checkinDate ?? '',
      loan.renewals,
      loan.fine.toFixed(2),
    ].join(','),
  );
  return [header, ...rows].join('\n');
}

export interface BenchmarkRow {
  vendor: string;
  satisfaction: number;
  adoption: number;
}

export const ILS_BENCHMARK: BenchmarkRow[] = [
  { vendor: 'FOLIO', satisfaction: 4.5, adoption: 78 },
  { vendor: 'Alma', satisfaction: 4.1, adoption: 91 },
  { vendor: 'Koha', satisfaction: 4.3, adoption: 64 },
  { vendor: 'Polaris', satisfaction: 3.9, adoption: 52 },
  { vendor: 'Bibliocore', satisfaction: 4.4, adoption: 69 },
];


