import { ledgerHandlers } from "./ledger-backend";
import { parcelHandlers } from "./parcel-backend";

/** Every fixture backend's request handlers, for MSW in the browser or in Node. */
export const handlers = [...ledgerHandlers, ...parcelHandlers];

export { LEDGER_ENDPOINT } from "./ledger-backend";
export { PARCEL_BASE } from "./parcel-backend";
