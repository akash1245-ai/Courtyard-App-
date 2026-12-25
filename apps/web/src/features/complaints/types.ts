import type { components } from "@courtyard/contracts";

export type Complaint = components["schemas"]["Complaint"];
export type ComplaintPage = components["schemas"]["ComplaintPage"];
export type ComplaintCategory = components["schemas"]["Category"];
export type ComplaintState = components["schemas"]["State"];
export type ComplaintPriority = components["schemas"]["Priority"];
export type ComplaintFile = components["schemas"]["File"];
export type Staff = components["schemas"]["Staff"];
export type StaffPage = components["schemas"]["StaffPage"];

export interface ComplaintFilters {
  category?: ComplaintCategory;
  status?: ComplaintState;
  priority?: ComplaintPriority;
  limit?: number;
}

export interface ComplaintListFilters extends ComplaintFilters {
  cursor?: string;
}

export interface CreateComplaintInput {
  category: ComplaintCategory;
  description: string;
  image?: File;
}

export type ComplaintUpdateKind = "comment" | "feedback";
export type ComplaintNextStatus = "in_progress" | "resolved" | "closed";
