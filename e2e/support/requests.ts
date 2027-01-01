/**
 * The requests a step's result depends on, as the toolkit matches them: a
 * string is contained in `"<METHOD> <url>"`. Only the Worker's API is named;
 * the dev server's module loads never keep a wait going.
 */
const API = `http://localhost:${process.env.E2E_API_PORT ?? "18787"}`;

/** Passkey ceremonies and the session around them. */
export const AUTH = `${API}/auth/`;
/** The account's copy of the data, read after sign-in and written by sync. */
export const STATE = `${API}/state`;
/** Generation work handed to the server, and the app's looks at it. */
export const JOBS = `${API}/jobs`;
/** Ideas and proposed settings, answered in the request. */
export const SUGGEST = `${API}/suggest`;

/** The feed the server builds, the profile it is built from, and orders for a run. */
export const FEED = `${API}/feed`;
/** The year recaps of the account. */
export const RECAPS = `${API}/recaps`;

/** An order for a feed run now. */
export const FEED_REFRESH = /^POST .*\/feed\/refresh$/;

/** Everything that brings an account onto the device: sign-in, then its data. */
export const SIGN_IN = [AUTH, STATE] as const;

/** A sync that sends the device's data to the account. */
export const STATE_SENT = /^PUT .*\/state$/;
/** One generation job handed to the server. */
export const JOB_SUBMITTED = /^POST .*\/jobs$/;
