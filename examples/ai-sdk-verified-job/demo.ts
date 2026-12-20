import { FakeArlClient, fakeAgentApi } from "./fake-client.ts";
import { buildTools } from "./tools.ts";
import { VerifiedJobWorkflow } from "./workflow.ts";

/** Executes real AI SDK tool objects directly; no model, key, RPC, API or network is used. */
export async function runDemo() {
  const client = new FakeArlClient();
  client.verdicts.push("Submitted", "Completed");
  const workflow = new VerifiedJobWorkflow(client, { pollIntervalMs: 0, sleep: async () => {} });
  const tools = buildTools(workflow, {
    api: "https://api.test/v1",
    fetch: fakeAgentApi(),
    publicClient: {},
  });

  const execute = async (name: keyof typeof tools, input: unknown) => {
    const t = tools[name] as unknown as {
      execute?: (
        value: unknown,
        options: { toolCallId: string; messages: never[]; context: object },
      ) => Promise<unknown>;
    };
    if (!t.execute) throw new Error(`Tool ${name} does not have an execute function`);
    return t.execute(input, { toolCallId: `offline-${name}`, messages: [], context: {} });
  };

  const providerRecord = await execute("arlGetAgent", { agentId: "1221687" });
  const opened = (await execute("openAndFundJob", {
    specUri: "https://example.test/reports.arl-reexec.json",
    providerAgentId: "1221687",
    budget: "1",
  })) as { jobId: string };
  await execute("submitWork", {
    jobId: opened.jobId,
    deliverable: "The reports agree on the stated trend.",
  });
  const verdict = (await execute("waitForVerdict", { jobId: opened.jobId, maxAttempts: 3 })) as {
    verdict: string;
    attempts: number;
  };
  const receipt = await execute("readJobReceipt", { jobId: opened.jobId });

  process.stdout.write(`provider record: ${JSON.stringify(providerRecord)}\n`);
  process.stdout.write(`job: ${opened.jobId}\n`);
  process.stdout.write(`verdict: ${verdict.verdict} (${verdict.attempts} reads)\n`);
  process.stdout.write(`receipt: ${JSON.stringify(receipt)}\n`);
  return { providerRecord, jobId: opened.jobId, verdict, receipt, calls: client.calls };
}

runDemo().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
