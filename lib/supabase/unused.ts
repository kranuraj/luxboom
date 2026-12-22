// Stands in, in the browser only, for the parts of the Supabase library the site's pages never use:
// live updates, file storage and edge functions (next.config.ts, resolveAlias). Every page downloads
// about 25 KB less. The server keeps the real ones (chart history is read from storage there).
// To use one of these in the browser, remove its line from next.config.ts first.

/** The client makes one of these when it starts and tells it about each new sign-in. */
export class RealtimeClient {
  async setAuth() {}
  getChannels() {
    return [];
  }
  channel(): never {
    throw new Error("Live updates are left out of the browser (lib/supabase/unused.ts)");
  }
}

export class StorageClient {
  from(): never {
    throw new Error("Storage is left out of the browser (lib/supabase/unused.ts)");
  }
}
export class StorageApiError extends Error {}

export class FunctionsClient {
  invoke(): never {
    throw new Error("Functions are left out of the browser (lib/supabase/unused.ts)");
  }
}
export class FunctionsError extends Error {}
export class FunctionsFetchError extends FunctionsError {}
export class FunctionsHttpError extends FunctionsError {}
export class FunctionsRelayError extends FunctionsError {}
export const FunctionRegion = {};
