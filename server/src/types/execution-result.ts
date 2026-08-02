export interface ExecutionResultRecord {
  id: string;
  hash: string;
  language: string;
  code: string;
  stdout: string | null;
  stderr: string | null;
  verdict: string | null;
  executionTime: number | null;
  createdAt: Date;
}

export interface CreateExecutionResultInput {
  hash: string;
  language: string;
  code: string;
  stdout?: string | null;
  stderr?: string | null;
  verdict?: string | null;
  executionTime?: number | null;
}
