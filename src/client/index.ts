/** The OAuth client is configured by the installing Jive server. */
export const convexIdentity = {
  system: "convex", name: "Convex", connectHosts: [],
  connect: { inputs: [], steps: [{ kind: "oauth-pkce" }, { kind: "done" }] },
} as const;

export const convexOAuth = { authorizationEndpoint: "https://dashboard.convex.dev/oauth/authorize/team", scopes: [] } as const;
