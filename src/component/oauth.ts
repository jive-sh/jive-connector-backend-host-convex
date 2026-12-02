import { Effect, Schema } from "effect";
import { ManagementRequestFailed } from "./managementApi/interface";

const Callback = Schema.fromJsonString(Schema.Struct({
  code: Schema.NonEmptyString, verifier: Schema.NonEmptyString, redirectUri: Schema.String,
  serverName: Schema.NonEmptyString, serverUrl: Schema.NonEmptyString, ownProject: Schema.NonEmptyString,
}));

export const oauthCallback = Schema.decodeUnknownOption(Callback);

const refusal = (detail: string) => new ManagementRequestFailed({ purpose: "connect", detail });

/** Only the trusted Jive server supplies the recorded target; the OAuth response supplies only authorization. */
export function exchangeOAuth(callback: typeof Callback.Type) {
  return Effect.tryPromise({
    try: async () => {
      const clientId = process.env["CONVEX_OAUTH_CLIENT_ID"];
      const clientSecret = process.env["CONVEX_OAUTH_CLIENT_SECRET"];
      const redirectUri = process.env["CONVEX_OAUTH_REDIRECT_URI"];
      const api = new URL(process.env["CONVEX_MANAGEMENT_API_URL"] ?? "https://api.convex.dev/v1");
      const redirect = new URL(callback.redirectUri);
      const server = new URL(callback.serverUrl);
      if (!clientId || !clientSecret || redirectUri !== redirect.href || redirect.protocol !== "https:"
        || redirect.pathname !== "/connectors/oauth/callback" || redirect.username || redirect.password || redirect.search || redirect.hash
        || server.protocol !== "https:" || callback.serverName === callback.ownProject
        || !/^[A-Za-z0-9_-]{43,128}$/.test(callback.verifier)) return null;
      if (api.protocol !== "https:" && !(api.protocol === "http:" && api.hostname === "127.0.0.1")) return null;
      const reply = await fetch(new URL("/oauth/token", api), {
        method: "POST", redirect: "manual", signal: AbortSignal.timeout(20_000),
        body: new URLSearchParams({
          grant_type: "authorization_code", client_id: clientId, client_secret: clientSecret,
          code: callback.code, code_verifier: callback.verifier, redirect_uri: redirectUri,
        }),
      });
      if (!reply.ok) return null;
      const answer = await reply.json();
      if (typeof answer?.access_token !== "string" || answer.access_token === "" || String(answer.token_type).toLowerCase() !== "bearer") return null;
      return answer.access_token as string;
    },
    catch: () => refusal("the Convex OAuth endpoint could not be reached"),
  }).pipe(Effect.flatMap((token) => token === null ? Effect.fail(refusal("Convex refused the server authorization")) : Effect.succeed(token)));
}
