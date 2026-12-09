import { isBlockingPatronStatus, isHoldWaiting, ITEM_STATUS, PATRON_STATUS } from './constants';
import { addLoanDays, daysBetween, todayIso } from './dates';
import type {
  Hold,
  Item,
  Loan,
  LoanPolicy,
  Patron,
  Settings,
} from './types';

export type DecisionCode =
  | 'ok'
  | 'patron_blocked'
  | 'patron_expired'
  | 'fine_threshold'
  | 'loan_limit'
  | 'item_unavailable'
  | 'item_on_hold'
  | 'renewal_limit'
  | 'hold_queue'
  | 'overdue_renewal'
  | 'not_on_loan';

export interface CirculationDecision {
  allowed: boolean;
  code: DecisionCode;
  message: string;
  dueDate?: string;
  warnings: string[];
}

export interface CheckoutInput {
  patron: Patron;
  item: Item;
  policy: LoanPolicy;
  loans: readonly Loan[];
  holds: readonly Hold[];
  settings: Settings;
  today?: string;
}

export interface RenewalInput {
  loan: Loan;
  item: Item;
  patron: Patron;
  policy: LoanPolicy;
  holds: readonly Hold[];
  settings: Settings;
  today?: string;
}

export function activeLoansFor(patronId: string, loans: readonly Loan[]): Loan[] {
  return loans.filter((loan) => loan.patronId === patronId && loan.checkinDate === null);
}

export function findPolicy(
  policies: readonly LoanPolicy[],
  group: Patron['group'],
  material: Item['itemType'],
): LoanPolicy {
  return (
    policies.find((policy) => policy.group === group && policy.material === material) ??
    policies.find((policy) => policy.group === group && policy.material === 'Monografía') ??
    policies[0]
  );
}

export function isPatronBlocked(patron: Patron, settings: Settings, today = todayIso()): boolean {
  if (isBlockingPatronStatus(patron.status)) return true;
  if (patron.status === PATRON_STATUS.Expirado) return true;
  if (patron.expirationDate && daysBetween(today, patron.expirationDate) < 0) return true;
  return patron.fines > settings.maxFineBlock;
}

export function calculateDueDate(
  startIso: string,
  policy: LoanPolicy,
  settings: Settings,
): string {
  return addLoanDays(startIso, policy.loanDays, settings.holidays);
}

export function calculateOverdueFine(
  dueIso: string,
  returnIso: string,
  policy: LoanPolicy,
): number {
  const daysLate = Math.max(0, daysBetween(dueIso, returnIso));
  const chargeable = Math.max(0, daysLate - policy.graceDays);
  return Math.round(chargeable * policy.finePerDay * 100) / 100;
}

export function pendingHoldsFor(bibId: string, holds: readonly Hold[]): Hold[] {
  return holds
    .filter((hold) => hold.bibId === bibId && isHoldWaiting(hold.status))
    .sort((a, b) => a.priority - b.priority);
}

export function nextHoldPriority(holds: readonly Hold[]): number {
  return holds.reduce((max, hold) => Math.max(max, hold.priority), 0) + 1;
}

export function evaluateCheckout(input: CheckoutInput): CirculationDecision {
  const { patron, item, policy, loans, holds, settings } = input;
  const today = input.today ?? todayIso();
  const warnings: string[] = [];

  if (isBlockingPatronStatus(patron.status)) {
    return {
      allowed: false,
      code: 'patron_blocked',
      message: `El usuario ${patron.firstName} ${patron.lastName} está ${patron.status.toLowerCase()}; regularice su situación en Mostrador.`,
      warnings,
    };
  }
  if (patron.status === PATRON_STATUS.Expirado || daysBetween(today, patron.expirationDate) < 0) {
    return {
      allowed: false,
      code: 'patron_expired',
      message: 'El carné está vencido. Renueve la matrícula antes de prestar material.',
      warnings,
    };
  }
  if (patron.fines > settings.maxFineBlock) {
    return {
      allowed: false,
      code: 'fine_threshold',
      message: `Deuda de ${patron.fines.toFixed(2)} € supera el umbral de bloqueo (${settings.maxFineBlock.toFixed(2)} €).`,
      warnings,
    };
  }
  if (item.status !== ITEM_STATUS.Disponible) {
    return {
      allowed: false,
      code: 'item_unavailable',
      message: `El ejemplar ${item.barcode} no está disponible (${item.status}).`,
      warnings,
    };
  }
  if (activeLoansFor(patron.id, loans).length >= policy.maxLoans) {
    return {
      allowed: false,
      code: 'loan_limit',
      message: `El perfil alcanzó el límite de ${policy.maxLoans} préstamos simultáneos.`,
      warnings,
    };
  }

  const queue = pendingHoldsFor(item.bibId, holds);
  const queueHead = queue[0];
  if (queueHead && queueHead.patronId !== patron.id) {
    return {
      allowed: false,
      code: 'item_on_hold',
      message: `El ejemplar está reservado para ${queueHead.patronName} (prioridad P${queueHead.priority}).`,
      warnings,
    };
  }
  if (queueHead && queueHead.patronId === patron.id) {
    warnings.push('La reserva del usuario se cumplirá con este préstamo.');
  }
  if (policy.graceDays === 0) {
    warnings.push('Este perfil no tiene período de gracia.');
  }

  return {
    allowed: true,
    code: 'ok',
    message: `Préstamo autorizado por ${policy.loanDays} días (${policy.maxRenewals} renovaciones).`,
    dueDate: calculateDueDate(today, policy, settings),
    warnings,
  };
}

export function evaluateRenewal(input: RenewalInput): CirculationDecision {
  const { loan, item, patron, policy, holds, settings } = input;
  const today = input.today ?? todayIso();
  const warnings: string[] = [];

  if (loan.checkinDate) {
    return {
      allowed: false,
      code: 'not_on_loan',
      message: 'El préstamo ya fue devuelto.',
      warnings,
    };
  }
  if (daysBetween(loan.dueDate, today) > 0) {
    return {
      allowed: false,
      code: 'overdue_renewal',
      message: 'Las renovaciones no están permitidas sobre préstamos vencidos.',
      warnings,
    };
  }
  if (loan.renewals >= policy.maxRenewals) {
    return {
      allowed: false,
      code: 'renewal_limit',
      message: `Se alcanzó el máximo de ${policy.maxRenewals} renovaciones para este perfil.`,
      warnings,
    };
  }
  const otherHolds = pendingHoldsFor(item.bibId, holds).filter((hold) => hold.patronId !== patron.id);
  if (otherHolds.length > 0) {
    return {
      allowed: false,
      code: 'hold_queue',
      message: `Existen ${otherHolds.length} reserva(s) pendiente(s) de otros usuarios.`,
      warnings,
    };
  }
  if (isPatronBlocked(patron, settings, today)) {
    return {
      allowed: false,
      code: 'patron_blocked',
      message: 'El usuario mantiene un bloqueo activo.',
      warnings,
    };
  }

  const base = loan.dueDate;
  return {
    allowed: true,
    code: 'ok',
    message: `Renovación ${loan.renewals + 1} de ${policy.maxRenewals} autorizada.`,
    dueDate: addLoanDays(base, policy.loanDays, settings.holidays),
    warnings,
  };
}

export function summarizeFines(patron: Patron, loans: readonly Loan[]): number {
  const total = loans
    .filter((loan) => loan.patronId === patron.id && loan.fine > 0)
    .reduce((sum, loan) => sum + loan.fine, 0);
  return Math.round((patron.fines + total) * 100) / 100;
}

export function overdueLoans(loans: readonly Loan[], today = todayIso()): Loan[] {
  return loans.filter(
    (loan) => loan.checkinDate === null && daysBetween(loan.dueDate, today) > 0,
  );
}

export function policyLabel(policy: LoanPolicy): string {
  return `${policy.group} · ${policy.material}: ${policy.loanDays} d, ${policy.maxRenewals} ren., ${policy.finePerDay.toFixed(2)} €/día`;
}


