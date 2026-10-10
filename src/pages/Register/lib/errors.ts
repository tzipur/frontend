/** The registration error catalog (REG 9). Every message lives under register.errors.<id>. */
export type ErrorId =
  | 'E00' | 'E01' | 'E02' | 'E03' | 'E04' | 'E05' | 'E06'
  | 'E10' | 'E11' | 'E12' | 'E13'
  | 'E20' | 'E21' | 'E22'
  | 'E30' | 'E31' | 'E32' | 'E33' | 'E34'
  | 'E40' | 'E41' | 'E42' | 'E43' | 'E44' | 'E45';

export const errorKey = (id: ErrorId) => `register.errors.${id}`;

/**
 * Tells monitoring an unexpected error happened. Only the error id and the
 * HTTP status go out, never what the user typed (REG 9.1).
 */
export function reportError(id: ErrorId, status?: number) {
  console.warn('registration error', status === undefined ? { id } : { id, status });
}
