import type { components, NoticeTopic } from "@courtyard/contracts";

export type { NoticeTopic };

export type Notice = components["schemas"]["Notice"];
export type NoticePage = components["schemas"]["NoticePage"];
export type NoticeFile = components["schemas"]["File"];
export type Block = components["schemas"]["Block"];
export type BlockPage = components["schemas"]["BlockPage"];

/** Feed filters supported by GET /notices. Cursor pagination is handled by the query hook. */
export interface NoticeListFilters {
  category?: NoticeTopic;
  published?: boolean;
  unread?: boolean;
  limit?: number;
}

/** Validated form payload for POST /notices and PUT /notices/{id}. */
export interface NoticeFormInput {
  title: string;
  body: string;
  category: NoticeTopic;
  audience: Notice["audience"];
  blockIds: string[];
}
