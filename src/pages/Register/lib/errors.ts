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
export type LibErrorId =
  | 'LIB_E50' | 'LIB_E51' | 'LIB_E52' | 'LIB_E53' | 'LIB_E54' | 'LIB_E55'
  | 'LIB_E56' | 'LIB_E57' | 'LIB_E58' | 'LIB_E59' | 'LIB_E60';
/** The children screens' own errors (KIDS 9.2), under children.errors.<id>. */
export type KidsErrorId = 'KIDS_E70' | 'KIDS_E71' | 'KIDS_E72' | 'KIDS_E73';
/** The contact form's own errors (PROF 9), under contact.errors.<id>. */
export type ProfErrorId = 'PROF_E80' | 'PROF_E81';
/** The account screens' own errors (ACC 9.2), under account.errors.<id>. */
export type AccErrorId = 'ACC_E90' | 'ACC_E91' | 'ACC_E92' | 'ACC_E93' | 'ACC_E94';
/** The admin pages' own errors (ADM 3), under admin.errors.<id>. */
export type AdmErrorId = 'ADM_E95' | 'ADM_E96' | 'ADM_E97' | 'ADM_E98' | 'ADM_E99';
export type AnyErrorId = ErrorId | SignErrorId | LibErrorId | KidsErrorId | ProfErrorId | AccErrorId | AdmErrorId;

const NAMESPACES: [prefix: string, namespace: string][] = [
  ['SIGN_', 'signin'],
  ['LIB_', 'library'],
  ['KIDS_', 'children'],
  ['PROF_', 'contact'],
  ['ACC_', 'account'],
  ['ADM_', 'admin'],
];

export const errorKey = (id: AnyErrorId) => {
  for (const [prefix, namespace] of NAMESPACES) {
    if (id.startsWith(prefix)) return `${namespace}.errors.${id.slice(prefix.length)}`;
  }
  return `register.errors.${id}`;
};

/**
 * Tells monitoring an unexpected error happened. Only the error id and the
 * HTTP status go out, never what the user typed (REG 9.1).
 */
export function reportError(id: AnyErrorId, status?: number) {
  console.warn('registration error', status === undefined ? { id } : { id, status });
}
