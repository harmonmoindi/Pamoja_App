import { LifecycleStage } from "@/data/constants/lifecycle";

export type RequestUrgency = "Low" | "Medium" | "High";

export type ReceiptOutcome = "complete" | "partial" | "not_received" | "discrepancy";

export interface AssistanceRequest {
  id: number;
  reference: string | null;
  beneficiaryId: number;
  beneficiaryName: string | null;
  organizationId: number | null;
  title: string;
  category: string;
  county: string;
  summary: string;
  resource: string;
  quantity: number;
  allocated: number;
  unit: string;
  urgency: RequestUrgency;
  stage: LifecycleStage;
  priority: string | null;
  createdAt: string;
  updatedAt: string;
}

export function beneficiaryLabel(
  request: Pick<AssistanceRequest, "beneficiaryId" | "beneficiaryName">,
) {
  const name = request.beneficiaryName?.trim();
  return name || `Beneficiary #${request.beneficiaryId}`;
}

export type AssistanceRequestCreate = {
  title: string;
  category: string;
  county: string;
  summary: string;
  resource: string;
  quantity: number;
  unit?: string;
  urgency?: RequestUrgency;
  organizationId: number;
};

export type VerifiedOrganization = {
  id: number;
  name: string;
  categories: string[];
  counties: string[];
};

export interface ReceiptConfirmation {
  id: number;
  deliveryId: number;
  requestId: number;
  beneficiaryId: number;
  outcome: ReceiptOutcome;
  comments: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ReceiptCreate = {
  deliveryId: number;
  outcome: ReceiptOutcome;
  comments?: string | null;
};
