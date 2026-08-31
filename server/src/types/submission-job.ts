export type SubmissionJobData = {
  submissionId: string;
  language: string;
  code: string;
  stdin?: string;
  correlationId: string;
  userId: string;
};
