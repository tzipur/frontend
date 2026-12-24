/** zxcvbn's score: 0 is guessed at once, 4 is very hard to guess. */
export type Score = 0 | 1 | 2 | 3 | 4;

/** Scores below this block the password (REG 3.1.3). */
export const MIN_SCORE: Score = 2;

/** How long submitting waits for the checker before the rules alone decide. */
export const LOAD_TIMEOUT_MS = 5000;

export type Scorer = (password: string, userInputs: string[]) => Score;

let loading: Promise<Scorer> | null = null;

/**
 * Loads zxcvbn with its common-passwords dictionary once, on first use, so
 * only step 3 downloads it. After a failure the next call imports again,
 * though some browsers answer from their cached failure.
 */
export function loadScorer(): Promise<Scorer> {
  if (!loading) {
    const load = Promise.all([import('@zxcvbn-ts/core'), import('@zxcvbn-ts/language-common')]).then(
      ([core, common]) => {
        const zxcvbn = new core.ZxcvbnFactory({ graphs: common.adjacencyGraphs, dictionary: common.dictionary });
        return (password: string, userInputs: string[]) => zxcvbn.check(password, userInputs).score;
      },
    );
    loading = load;
    load.catch(() => {
      if (loading === load) loading = null;
    });
  }
  return loading;
}

/** The password's score, or null when the checker didn't load in time. */
export async function passwordScore(
  password: string,
  userInputs: string[],
  timeoutMs = LOAD_TIMEOUT_MS,
): Promise<Score | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), timeoutMs);
  });
  try {
    const scorer = await Promise.race([loadScorer(), timeout]);
    return scorer ? scorer(password, userInputs) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** The email and its name part, so a password built from them scores low. */
export const emailInputs = (email: string) => (email ? [email, email.split('@')[0]] : []);
