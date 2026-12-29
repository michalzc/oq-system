/**
 * Loaded by mocha before any test (`.mocharc.json`): drops what the system itself logs, so that a failing run shows the
 * failures and not the messages of tests that provoke errors. `OQ_TEST_LOGS=1` keeps them.
 */
if (!process.env.OQ_TEST_LOGS) {
  for (const method of ['log', 'error']) {
    const write = console[method].bind(console);
    // The prefix of `utils/logger.js`, which binds the console functions when it is imported.
    console[method] = (...args) => {
      if (args[0] !== 'OQ System |') write(...args);
    };
  }
}
