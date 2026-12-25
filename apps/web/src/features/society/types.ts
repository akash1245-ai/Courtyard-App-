import type { components } from "@courtyard/contracts";

export type Society = components["schemas"]["Society"];
export type Block = components["schemas"]["Block"];
export type BlockPage = components["schemas"]["BlockPage"];
export type Flat = components["schemas"]["Flat"];
export type FlatPage = components["schemas"]["FlatPage"];
export type Staff = components["schemas"]["Staff"];
export type StaffPage = components["schemas"]["StaffPage"];
export type Resident = components["schemas"]["User"];
export type ResidentPage = components["schemas"]["UserPage"];

export interface UpdateSocietyInput {
  version: number;
  name: string;
  address: string;
}

export interface CreateBlockInput {
  name: string;
}

export interface CreateFlatInput {
  blockId: string;
  label: string;
}

export interface CreateStaffInput {
  name: string;
  trade: string;
}

export interface CreateResidentInput {
  name: string;
  email: string;
  password: string;
  flatId: string;
}

export interface UpdateResidentInput {
  version: number;
  name: string;
  flatId: string;
  active: boolean;
}
