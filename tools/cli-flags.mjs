/**
 * The flags a tool was given. Exits with an error on any other argument, so that a mistyped or unsupported one
 * (`--help`) never starts a run that writes. Call it before the tool does anything.
 * @param {string} tool the name its errors start with
 * @param {string[]} allowed
 * @param {string[]} [argv]
 * @returns {Set<string>}
 */
export function readFlags(tool, allowed, argv = process.argv.slice(2)) {
  const unknown = argv.find((argument) => !allowed.includes(argument));
  if (unknown !== undefined) {
    console.error(`${tool}: unknown argument '${unknown}'; expected ${allowed.join(', ')} or none`);
    process.exit(1);
  }
  return new Set(argv);
}
