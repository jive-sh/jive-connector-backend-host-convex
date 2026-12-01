import { Context, Data, type Effect, type Option } from "effect";

/**
 * Convex's Management API failed or answered something else. `detail` names the status or the shape, never Convex's
 * reply or the token: a deploy job prints it in a public log.
 */
export class ManagementRequestFailed extends Data.TaggedError("ManagementRequestFailed")<{
  readonly purpose: string;
  readonly detail: string;
}> {
  override get message(): string {
    return `Convex could not ${this.purpose}: ${this.detail}`;
  }
}

export interface ConvexProject {
  readonly id: number;
  readonly slug: string;
}

export interface ConvexCloudDeployment {
  /** Convex's generated name, e.g. `happy-otter-123`. */
  readonly name: string;
  readonly url: string;
}

export interface MintedDeployKey {
  readonly deployKey: string;
  readonly expiresAt: number;
}

/** Convex's cloud, as a team access token reaches it (https://docs.convex.dev/management-api). */
export interface IManagementApi {
  /** The team a team access token belongs to; fails for any other kind of token. */
  teamOfToken(token: string): Effect.fn.Return<number, ManagementRequestFailed>;
  findProject(input: { readonly token: string; readonly team: number; readonly slug: string }): Effect.fn.Return<Option.Option<ConvexProject>, ManagementRequestFailed>;
  /** Creates the project; fails if Convex gave it another slug, since every later call finds it by this one. */
  createProject(input: { readonly token: string; readonly team: number; readonly slug: string }): Effect.fn.Return<ConvexProject, ManagementRequestFailed>;
  /** Every cloud production deployment of the project: Convex allows several, so none of them is "the" one. */
  productionDeployments(input: { readonly token: string; readonly project: ConvexProject }): Effect.fn.Return<ReadonlyArray<ConvexCloudDeployment>, ManagementRequestFailed>;
  createProductionDeployment(input: { readonly token: string; readonly project: ConvexProject; readonly region: string }): Effect.fn.Return<ConvexCloudDeployment, ManagementRequestFailed>;
  /** A key for one deployment that Convex ends an hour after it was made. */
  createDeployKey(input: { readonly token: string; readonly deployment: ConvexCloudDeployment; readonly keyName: string }): Effect.fn.Return<MintedDeployKey, ManagementRequestFailed>;
}
export class ManagementApi extends Context.Service<ManagementApi, IManagementApi>()("ManagementApi") {}
