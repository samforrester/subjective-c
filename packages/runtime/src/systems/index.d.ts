import type { SubjectivePlan } from "@subjective-c/core";
export type SystemRecord = {
  id: number;
  name: string;
  detail?: string;
  amount?: number | string;
  image?: string;
  saved?: boolean;
};
export function renderSystemCollection(plan: SubjectivePlan, rows: readonly SystemRecord[]): string;
