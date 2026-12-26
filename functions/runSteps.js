// Traitements planifiés indépendants, l'un après l'autre : l'échec de l'un n'empêche pas les suivants. L'erreur est
// relancée à la fin, pour que l'exécution reste signalée en échec.
async function runSteps(steps, { onError = () => {} } = {}) {
  const failures = [];
  for (const [name, run] of steps) {
    try {
      await run();
    } catch (error) {
      failures.push(name);
      onError(name, error);
    }
  }
  if (failures.length) throw new Error(`Failed steps: ${failures.join(", ")}`);
}

module.exports = { runSteps };
