// Rows arrive in timestamp order. A session can only advance one step
// per event, including when the same event occurs twice in the definition.
export function measureJourney(
  steps: readonly string[],
  rows: Iterable<[string, string]>,
) {
  const progress = new Map<string, number>();
  const counts = steps.map(() => 0);
  for (const [session, event] of rows) {
    const index = progress.get(session) ?? 0;
    if (steps[index] !== event) continue;
    counts[index] = (counts[index] ?? 0) + 1;
    progress.set(session, index + 1);
  }
  return counts;
}
