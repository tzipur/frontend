/** The registration error catalog (REG 9). Every message lives under register.errors.<id>. */
export type ErrorId =
  | 'E00' | 'E01' | 'E02' | 'E03' | 'E04' | 'E05' | 'E06'
  | 'E10' | 'E11' | 'E12' | 'E13'
  | 'E20' | 'E21' | 'E22'
  | 'E30' | 'E31' | 'E32' | 'E33' | 'E34'
  | 'E40' | 'E41' | 'E42' | 'E43' | 'E44' | 'E45' | 'E46';

/**
 * Sign-in's own errors (SIGN 9.2), under signin.errors.<id>. The shared ones
 * (E-00 to E-06) and the password rules come from the catalog above; SIGN
 * cites those as "REG E-xx". The prefix keeps SIGN E-10 apart from REG E-10.
 */
export type SignErrorId = 'SIGN_E10' | 'SIGN_E11' | 'SIGN_E12' | 'SIGN_E32' | 'SIGN_E33' | 'SIGN_E40' | 'SIGN_E41';
/** The library's own errors (LIB 9.2), under library.errors.<id>. */
export type LibErrorId = 'LIB_E50' | 'LIB_E51' | 'LIB_E52' | 'LIB_E53' | 'LIB_E59' | 'LIB_E60';
export type AnyErrorId = ErrorId | SignErrorId | LibErrorId;

export const errorKey = (id: AnyErrorId) => {
  if (id.startsWith('SIGN_')) return `signin.errors.${id.slice('SIGN_'.length)}`;
  if (id.startsWith('LIB_')) return `library.errors.${id.slice('LIB_'.length)}`;
  return `register.errors.${id}`;
};

/**
 * Tells monitoring an unexpected error happened. Only the error id and the
 * HTTP status go out, never what the user typed (REG 9.1).
 */
export function reportError(id: AnyErrorId, status?: number) {
  console.warn('registration error', status === undefined ? { id } : { id, status });
}
