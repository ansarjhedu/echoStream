/**
 * Turns Vitest's JSON reporter output into docs/TEST_REPORT.md.
 *   node backend/scripts/writeTestReport.js
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const source = path.join(dir, '../test-results.json');
const dest = path.join(dir, '../../docs/TEST_REPORT.md');

if (!fs.existsSync(source)) {
  console.error('Missing backend/test-results.json. Run npm test in backend first.');
  process.exit(1);
}

const report = JSON.parse(fs.readFileSync(source, 'utf8'));
const files = report.testResults || [];
const lines = [
  '# EchoStream test report',
  '',
  `Generated: ${new Date().toISOString()}`,
  '',
  `- Files: ${files.length}`,
  `- Suites: ${report.numTotalTestSuites ?? files.length}`,
  `- Tests: ${report.numTotalTests ?? 0}`,
  `- Passed: ${report.numPassedTests ?? 0}`,
  `- Failed: ${report.numFailedTests ?? 0}`,
  `- Pending: ${report.numPendingTests ?? 0}`,
  '',
  '## Suites',
  '',
];

for (const file of files) {
  const name = path.relative(path.join(dir, '..'), file.name || '').replaceAll('\\', '/');
  const assertions = file.assertionResults || [];
  const failed = assertions.filter((a) => a.status === 'failed').length;
  lines.push(`### ${name || file.name}`);
  lines.push('');
  lines.push(`- Tests: ${assertions.length}`);
  lines.push(`- Passed: ${assertions.length - failed}`);
  lines.push(`- Failed: ${failed}`);
  lines.push('');
  for (const assertion of assertions) {
    const title = [...(assertion.ancestorTitles || []), assertion.title].filter(Boolean).join(' > ');
    lines.push(`- ${assertion.status}: ${title}`);
    if (assertion.failureMessages?.length) {
      lines.push('');
      lines.push('```');
      lines.push(assertion.failureMessages.join('\n').slice(0, 1200));
      lines.push('```');
      lines.push('');
    }
  }
  lines.push('');
}

fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.writeFileSync(dest, lines.join('\n'));
console.log(`Wrote ${dest}`);
