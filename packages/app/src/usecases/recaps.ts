import { err, ok, type Recap, type RecapEntry, type RecapList, type Result } from "@pna/core";
import type { AppContext } from "../container.js";
import { appError, type AppError } from "../errors.js";
import type { RecapGateway } from "../ports/recaps.js";

/** User-facing copy: the UI speaks Russian by design. */
const NO_RECAPS: AppError = appError("offline", "Итоги года приходят с сервера — войдите в аккаунт");
const NOT_FOUND: AppError = appError("not_found", "Таких итогов нет — вернитесь к списку");

/** Which recap to open: a topic's year, and its id when the list already told it. */
export interface RecapAddress {
  readonly topicId: string;
  readonly year: number;
  readonly id?: string;
}

/** What opening a recap found: the recap itself, or the entry of one still being written. */
export interface RecapOpened {
  readonly entry?: RecapEntry;
  readonly recap?: Recap;
}

const withRecaps = <T>(
  ctx: AppContext,
  call: (gateway: RecapGateway) => Promise<Result<T, AppError>>,
): Promise<Result<T, AppError>> => (ctx.deps.recaps ? call(ctx.deps.recaps) : Promise.resolve(err(NO_RECAPS)));

export const loadRecaps = (ctx: AppContext): Promise<Result<RecapList, AppError>> =>
  withRecaps(ctx, (gateway) => gateway.list());

/** RC-8: orders the next missing recap; the server keeps it to one at a time. */
export const refreshRecaps = (ctx: AppContext): Promise<Result<RecapList, AppError>> =>
  withRecaps(ctx, (gateway) => gateway.refresh());

const openEntry = async (gateway: RecapGateway, entry: RecapEntry): Promise<Result<RecapOpened, AppError>> => {
  if (!entry.id) return ok({ entry });
  const recap = await gateway.item(entry.id);
  return recap.ok ? ok({ entry, recap: recap.value }) : recap;
};

/** RA-3: a recap by its address; a reload without the list asks for the list first. */
export const loadRecap = (ctx: AppContext, address: RecapAddress): Promise<Result<RecapOpened, AppError>> =>
  withRecaps(ctx, async (gateway) => {
    if (address.id) {
      const recap = await gateway.item(address.id);
      return recap.ok ? ok({ recap: recap.value }) : recap;
    }
    const listed = await gateway.list();
    if (!listed.ok) return listed;
    const entry = listed.value.recaps.find((one) => one.topicId === address.topicId && one.year === address.year);
    return entry ? openEntry(gateway, entry) : err(NOT_FOUND);
  });
