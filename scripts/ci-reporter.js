import { appendFileSync } from "node:fs";
import { relative } from "node:path";

export default class CIReporter {
  failures = new Set();

  onTestEnd(test, result) {
    if (result.status === test.expectedStatus) return;
    const { file, line } = test.location;
    const location = relative(process.cwd(), file).replace(/[^a-zA-Z0-9._/-]/g, "_");
    this.failures.add(`${location}:${line} (${result.status})`);
  }

  onError() {
    this.failures.add("Playwright setup or runner error");
  }

  onEnd({ status }) {
    const report = [
      `### Playwright — ${status}`,
      ...Array.from(this.failures, failure => `- \`${failure}\``),
      "",
    ].join("\n");
    console.log(report);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
  }
}
