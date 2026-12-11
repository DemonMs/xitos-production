import crypto from 'node:crypto';
import { TRANSITIONS, validateMissionContract } from '../contracts/mission-contract.js';

export class InvalidStateTransitionError extends Error {
  constructor(from, to) {
    super(`Invalid mission transition: ${from} -> ${to}`);
    this.name = 'InvalidStateTransitionError';
  }
}

export function assertTransition(from, to) {
  if (!TRANSITIONS[from]?.includes(to)) throw new InvalidStateTransitionError(from, to);
  return true;
}

export function createMission(input, now = new Date()) {
  const normalized = {
    title: String(input.title || '').trim(),
    objective: String(input.objective || '').trim(),
    acceptanceCriteria: input.acceptanceCriteria || [],
    priority: input.priority || 'P2',
    dependencies: input.dependencies || [],
    autonomyLevel: Number(input.autonomyLevel ?? 2),
    risk: input.risk || 'normal',
    parentMissionId: input.parentMissionId || null,
    baseRef: String(input.baseRef || 'main'),
    idempotencyKey: input.idempotencyKey || crypto.randomUUID(),
    maxAttempts: Number(input.maxAttempts ?? 3),
    maxChildMissions: Number(input.maxChildMissions ?? 2),
    maxDispatches: Number(input.maxDispatches ?? 10)
  };
  const errors = validateMissionContract(normalized);
  if (errors.length) throw new Error(`Invalid mission contract: ${errors.join('; ')}`);
  if (normalized.acceptanceCriteria.length > 50) throw new Error('Too many acceptance criteria');
  if (normalized.dependencies.length > 100) throw new Error('Too many dependencies');
  if (normalized.maxAttempts < 1 || normalized.maxAttempts > 20) throw new Error('maxAttempts must be from 1 to 20');
  if (normalized.maxChildMissions < 0 || normalized.maxChildMissions > 20) throw new Error('Invalid maxChildMissions');
  if (normalized.maxDispatches < 1 || normalized.maxDispatches > 100) throw new Error('Invalid maxDispatches');
  return {
    id: crypto.randomUUID(),
    ...normalized,
    state: 'CREATED',
    attemptCount: 0,
    childCount: 0,
    dispatchCount: 0,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString()
  };
}
