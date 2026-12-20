import { arlGetAgent, type ArlToolsOptions } from "arl-ai-sdk";
import { tool } from "ai";
import { z } from "zod";

import type { VerifiedJobWorkflow } from "./workflow.ts";

const jobId = z.string().regex(/^[1-9]\d*$/, "jobId must be a positive decimal integer");

/** The record tool comes from arl-ai-sdk; job lifecycle tools invoke the same tested workflow. */
export function buildTools(workflow: VerifiedJobWorkflow, options: ArlToolsOptions = {}) {
  return {
    arlGetAgent: arlGetAgent(options),
    openAndFundJob: tool({
      description:
        "Open a committee-verified ARL job for the provider agent at this immutable spec URI, set its budget, and fund it once.",
      inputSchema: z.object({
        specUri: z.string().regex(/^(https|ipfs):\/\//, "specUri must be https or ipfs"),
        providerAgentId: z
          .string()
          .regex(/^[1-9]\d*$/, "providerAgentId must be a positive integer"),
        budget: z.string().regex(/^(?=.*[1-9])\d+(\.\d+)?$/, "budget must be above zero"),
        jobId: jobId.optional(),
      }),
      execute: (input) => workflow.openAndFundJob(input),
    }),
    submitWork: tool({
      description: "Submit the deliverable once for a funded ARL job.",
      inputSchema: z.object({ jobId, deliverable: z.string().min(1) }),
      execute: ({ jobId: id, deliverable }) => workflow.submitWork(id, deliverable),
    }),
    waitForVerdict: tool({
      description: "Poll the committee verdict, stopping after maxAttempts reads.",
      inputSchema: z.object({ jobId, maxAttempts: z.number().int().min(1).max(100).default(5) }),
      execute: ({ jobId: id, maxAttempts }) => workflow.waitForVerdict(id, maxAttempts),
    }),
    readJobReceipt: tool({
      description: "Read the portable receipt after the job reaches a finalized outcome.",
      inputSchema: z.object({ jobId }),
      execute: ({ jobId: id }) => workflow.readJobReceipt(id),
    }),
  };
}

export type VerifiedJobTools = ReturnType<typeof buildTools>;
