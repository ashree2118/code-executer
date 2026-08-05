export const SUBMISSION_RESULT_CHANNEL = "submission:result";

export type SubmissionResultStatus = "done" | "failed";

export interface SubmissionResultMessage {
  submissionId: string;
  status: SubmissionResultStatus;
  stdout: string;
  stderr: string;
  verdict?: string;
  cached?: boolean;
  source?: "redis" | "database";
}
