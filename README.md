# jive-connector-backend-host-convex

A Jive connector for managed Convex deployments. The installing app supplies a Convex team token and the organization's recorded server. The component seals the token using the app's `CONNECTION_KEY` and checks the caller's organization and grant before using it.

A deploy job with the `deploy` grant can get a key for its organization's recorded production deployment. The key expires after one hour. A pinned grant must match that deployment's Convex name. Key issuance refuses a missing or changed target. Creating a new managed server is a separate operation restricted to an `administer` grant. Self-hosted key issuance is unavailable.

The example app in `example/convex` shows how to install the component. The provider CLI builds the package and checks the generated Convex API against the backend-host contract. `bun test` exercises the grant checks and key issuance with an in-memory component and a fake Management API.
