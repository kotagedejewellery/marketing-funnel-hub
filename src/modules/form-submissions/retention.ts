const formSubmissionRetentionDays = 180;
const dayInMilliseconds = 24 * 60 * 60 * 1000;

/** Form responses submitted before this instant have passed retention. */
export function formSubmissionRetentionCutoff(now = new Date()) {
  return new Date(
    now.getTime() - formSubmissionRetentionDays * dayInMilliseconds,
  );
}
