export const STATES = Object.freeze([
  'CREATED',
  'QUEUED',
  'DISPATCHED',
  'IN_PROGRESS',
  'REVIEW_REQUIRED',
  'VALIDATING',
  'FAILED',
  'BLOCKED',
  'APPROVED',
  'COMPLETED'
]);

export const TRANSITIONS = Object.freeze({
  CREATED: ['QUEUED', 'BLOCKED', 'FAILED'],
  QUEUED: ['DISPATCHED', 'BLOCKED', 'FAILED'],
  DISPATCHED: ['IN_PROGRESS', 'REVIEW_REQUIRED', 'VALIDATING', 'FAILED', 'BLOCKED'],
  IN_PROGRESS: ['REVIEW_REQUIRED', 'VALIDATING', 'FAILED', 'BLOCKED'],
  REVIEW_REQUIRED: ['VALIDATING', 'APPROVED', 'FAILED', 'BLOCKED', 'COMPLETED'],
  VALIDATING: ['FAILED', 'APPROVED', 'COMPLETED', 'BLOCKED', 'REVIEW_REQUIRED'],
  FAILED: ['QUEUED', 'BLOCKED', 'COMPLETED'],
  BLOCKED: ['QUEUED', 'FAILED'],
  APPROVED: ['COMPLETED', 'FAILED', 'BLOCKED'],
  COMPLETED: []
});

export function validateMissionContract(input) {
  const errors = [];
  if (!input || typeof input !== 'object') return ['Contract must be an object'];
  if (!String(input.title || '').trim()) errors.push('title is required');
  if (!String(input.objective || '').trim()) errors.push('objective is required');
  if (!Array.isArray(input.acceptanceCriteria) || input.acceptanceCriteria.length === 0) {
    errors.push('acceptanceCriteria must contain at least one item');
  }
  if (input.acceptanceCriteria?.some(value => typeof value !== 'string' || !value.trim())) {
    errors.push('acceptanceCriteria items must be non-empty strings');
  }
  if (!['low', 'normal', 'high', 'critical'].includes(input.risk)) {
    errors.push('risk must be low, normal, high or critical');
  }
  const autonomy = Number(input.autonomyLevel);
  if (!Number.isInteger(autonomy) || autonomy < 0 || autonomy > 5) {
    errors.push('autonomyLevel must be an integer from 0 to 5');
  }
  if (input.priority && !['P0', 'P1', 'P2', 'P3'].includes(input.priority)) {
    errors.push('priority must be P0, P1, P2 or P3');
  }
  return errors;
}
