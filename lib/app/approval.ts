/**
 * The app's own link that only brings it back to the front, after the
 * approval page: the sign-in in progress carries on where it is. A
 * deployment's configure page can redirect here once approved, too.
 */
export const APPROVED_PATH = "fakts/approved";

/** Whether a link is the one that only brings the app back. */
export const isApprovedLink = (path: string) => path.replace(/^[a-z]+:\/\/\/?/i, "").replace(/^\//, "").startsWith(APPROVED_PATH);
