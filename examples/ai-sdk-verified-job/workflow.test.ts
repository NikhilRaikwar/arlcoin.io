import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { asSchema } from "ai";

import { FakeArlClient, fakeAgentApi } from "./fake-client.ts";
import { buildTools } from "./tools.ts";
import { VerifiedJobWorkflow } from "./workflow.ts";

type RunnableTool = {
  execute?: (
    input: unknown,
    options: { toolCallId: string; messages: never[]; context: object },
  ) => Promise<unknown>;
  description?: string;
  inputSchema: Parameters<typeof asSchema>[0];
};

function harness(client = new FakeArlClient()) {
  const workflow = new VerifiedJobWorkflow(client, { pollIntervalMs: 0, sleep: async () => {} });
  const tools = buildTools(workflow, {
    api: "https://api.test/v1",
    fetch: fakeAgentApi(),
    publicClient: {},
  });
  const call = async (name: keyof typeof tools, input: unknown) => {
    const tool = tools[name] as RunnableTool;
    const execute = tool.execute;
    if (!execute) throw new Error(`${name} should be executable`);
    return execute(input, { toolCallId: `test-${name}`, messages: [], context: {} });
  };
  return { client, tools, call };
}

void describe("AI SDK verified-job example", () => {
  void it("builds real SDK tools, reusing arl-ai-sdk for the provider record", async () => {
    const { tools } = harness();
    assert.deepEqual(Object.keys(tools).sort(), [
      "arlGetAgent",
      "openAndFundJob",
      "readJobReceipt",
      "submitWork",
      "waitForVerdict",
    ]);
    for (const tool of Object.values(tools)) {
      assert.equal(typeof tool.execute, "function");
      assert.ok(tool.description && tool.description.length > 10);
      const schema = await asSchema(tool.inputSchema).jsonSchema;
      assert.ok(schema);
    }
  });

  void it("runs provider read, open/fund, submit, bounded verdict polling and receipt through tool objects", async () => {
    const { client, call } = harness();
    client.verdicts.push("Submitted", "Completed");

    const record = await call("arlGetAgent", { agentId: "1221687" });
    assert.deepEqual(record, {
      agentId: "1221687",
      registered: true,
      record: { approved: 3, rejected: 0, expired: 0 },
    });
    const opened = (await call("openAndFundJob", {
      specUri: "https://example.test/report.arl-reexec.json",
      providerAgentId: "1221687",
      budget: "2",
    })) as { jobId: string; status: string; created: boolean; funded: boolean };
    const submitted = (await call("submitWork", {
      jobId: opened.jobId,
      deliverable: "The sample report is complete.",
    })) as { submitted: boolean };
    const verdict = (await call("waitForVerdict", { jobId: opened.jobId, maxAttempts: 3 })) as {
      verdict: string;
      attempts: number;
    };
    const receipt = await call("readJobReceipt", { jobId: opened.jobId });

    const names = client.calls.map(([name]) => name);
    assert.ok(names.indexOf("createJob") < names.indexOf("setBudget"));
    assert.ok(names.indexOf("setBudget") < names.indexOf("fund"));
    assert.ok(names.indexOf("fund") < names.indexOf("submit"));
    assert.ok(names.indexOf("submit") < names.indexOf("readVerdict"));
    assert.ok(names.indexOf("readVerdict") < names.indexOf("readJobReceipt"));
    assert.equal(opened.status, "Funded");
    assert.equal(opened.created, true);
    assert.equal(opened.funded, true);
    assert.equal(submitted.submitted, true);
    assert.equal(verdict.verdict, "approved");
    assert.equal(verdict.attempts, 2);
    assert.deepEqual(receipt, client.receipt);
  });

  void it("stops polling at the bound and refuses to read a pending receipt", async () => {
    const { client, call } = harness();
    const opened = (await call("openAndFundJob", {
      specUri: "https://example.test/pending.arl-reexec.json",
      providerAgentId: "1221687",
      budget: "1",
    })) as { jobId: string };
    await call("submitWork", { jobId: opened.jobId, deliverable: "Pending result" });
    client.verdicts.push("Submitted", "Submitted", "Submitted");

    const verdict = (await call("waitForVerdict", {
      jobId: opened.jobId,
      maxAttempts: 3,
    })) as { verdict: string; attempts: number };
    assert.deepEqual(verdict, {
      jobId: opened.jobId,
      verdict: "timeout",
      status: "Submitted",
      attempts: 3,
    });
    await assert.rejects(call("readJobReceipt", { jobId: opened.jobId }), /not finalized/);
    assert.equal(client.calls.filter(([name]) => name === "readVerdict").length, 3);
    assert.equal(client.calls.filter(([name]) => name === "readJobReceipt").length, 0);
  });

  void it("reports a finalized rejection and reads its receipt", async () => {
    const { client, call } = harness();
    const opened = (await call("openAndFundJob", {
      specUri: "https://example.test/review.arl-reexec.json",
      providerAgentId: "1221687",
      budget: "1",
    })) as { jobId: string };
    await call("submitWork", { jobId: opened.jobId, deliverable: "Rejected result" });
    client.verdicts.push("Rejected");

    const verdict = (await call("waitForVerdict", { jobId: opened.jobId })) as {
      verdict: string;
      attempts: number;
    };
    const receipt = await call("readJobReceipt", { jobId: opened.jobId });
    assert.equal(verdict.verdict, "rejected");
    assert.deepEqual(receipt, client.receipt);
  });

  void it("validates polling bounds before the client is called", async () => {
    const { client, call } = harness();
    await assert.rejects(call("waitForVerdict", { jobId: "701", maxAttempts: 0 }));
    assert.equal(client.calls.length, 0);
  });
});
