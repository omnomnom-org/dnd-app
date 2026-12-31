/** Reading JSON that came from outside, field by field: a field of the wrong type reads as empty. */
export type Json = Record<string, unknown>;

export const obj = (value: unknown): Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Json) : {};

export const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

export const num = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0;

export const str = (value: unknown): string => (typeof value === 'string' ? value : '');
