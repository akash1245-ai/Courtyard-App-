import type { components } from "@courtyard/contracts";

export type Visit = components["schemas"]["Visit"];
export type VisitPage = components["schemas"]["VisitPage"];
export type VisitState = components["schemas"]["VisitState"];
export type VisitSource = Visit["source"];
export type Block = components["schemas"]["Block"];
export type Flat = components["schemas"]["Flat"];
export type BlockPage = components["schemas"]["BlockPage"];
export type FlatPage = components["schemas"]["FlatPage"];

export interface VisitListFilters {
  flatId?: string;
  from?: string;
  before?: string;
  status?: VisitState;
  search?: string;
  cursor?: string;
  limit?: number;
}

export interface InviteInput {
  visitorName: string;
  mobile: string;
  purpose: string;
  expectedAt: string;
}

export interface WalkInInput {
  visitorName: string;
  mobile: string;
  purpose: string;
  flatId: string;
}
