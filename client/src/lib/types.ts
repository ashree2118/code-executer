export type Language = "python" | "javascript" | "java";

export type SubmissionStatus = "pending" | "running" | "done" | "failed";

export type SubmitResponse = {
  submissionId: string;
  correlationId?: string;
};

export type Submission = {
  id: string;
  language: string;
  code: string;
  status: SubmissionStatus;
  stdout: string | null;
  stderr: string | null;
  created_at?: string;
};

export type WebSocketMessage =
  | {
      type: "connected";
      submissionId: string;
      status: string;
    }
  | {
      type: "result";
      submissionId: string;
      status: "done" | "failed";
      stdout: string;
      stderr: string;
      verdict?: string;
      cached?: boolean;
    };

export type RunResult = {
  status: "done" | "failed";
  stdout: string;
  stderr: string;
  cached?: boolean;
};
