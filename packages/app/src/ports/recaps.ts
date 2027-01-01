import type { Recap, RecapList, Result } from "@pna/core";
import type { AppError } from "../errors.js";

/** The year recaps the server writes (RC-8): the app only reads them and may order the next one. */
export interface RecapGateway {
  list(): Promise<Result<RecapList, AppError>>;
  item(id: string): Promise<Result<Recap, AppError>>;
  /** Orders the next missing recap; the coworker takes it on its next round. */
  refresh(): Promise<Result<RecapList, AppError>>;
}
