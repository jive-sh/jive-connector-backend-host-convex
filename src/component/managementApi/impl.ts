import { Clock, Effect, Layer, Option, Schema, pipe } from "effect";
import { HttpClient, HttpClientRequest } from "effect/http";
import { ManagementApi, ManagementRequestFailed, type ConvexCloudDeployment, type ConvexProject, type IManagementApi } from "./interface";

export const CONVEX_MANAGEMENT_API_URL = "https://api.convex.dev/v1";

/** How long a minted deploy key lives: long enough for the deploy job that asked to push, then it ends on its own. */
export const DEPLOY_KEY_LIFETIME_MS = 60 * 60 * 1000;

/** What a minted deploy key may do: push code, and run functions after the push, internal ones included. */
const DEPLOY_KEY_ACTIONS = [
  "deployment:deploy",
  "deployment:functions:runInternalQueries",
  "deployment:functions:runInternalMutations",
  "deployment:functions:runInternalActions",
] as const;

const Project = Schema.Struct({ id: Schema.Number, slug: Schema.String });
const Deployment = Schema.Struct({ name: Schema.String, deploymentType: Schema.String, deploymentUrl: Schema.String, kind: Schema.Literal("cloud") });
/** Convex lists a person's local deployments beside the cloud ones, with no address; nothing here is one. */
const ListedDeployment = Schema.Union([Deployment, Schema.Struct({ kind: Schema.Literal("local") })]);
const TeamTokenDetails = Schema.Struct({ type: Schema.Literal("teamToken"), teamId: Schema.Number });
const DeployKey = Schema.Struct({ deployKey: Schema.String });

interface Request {
  readonly token: string;
  readonly purpose: string;
  readonly request: HttpClientRequest.HttpClientRequest;
}

class ManagementApiImpl implements IManagementApi {
  constructor(private readonly url: string, private readonly client: HttpClient.HttpClient) {}

  /** The answer's JSON in `schema`'s shape, or none for a 404. Every other failure names the call, never the reply. */
  private *ask<A>(input: Request & { readonly schema: Schema.Codec<A, unknown> }): Effect.fn.Return<Option.Option<A>, ManagementRequestFailed> {
    const failed = (detail: string) => new ManagementRequestFailed({ purpose: input.purpose, detail });
    const response = yield* pipe(
      this.client.execute(pipe(input.request, HttpClientRequest.bearerToken(input.token))),
      Effect.mapError(() => failed("it could not be reached")),
    );
    if (response.status === 404) return Option.none();
    if (response.status < 200 || response.status >= 300) return yield* Effect.fail(failed(`it answered HTTP ${response.status}`));
    const json = yield* pipe(response.json, Effect.mapError(() => failed("its answer is not JSON")));
    const decoded = yield* pipe(Schema.decodeUnknownEffect(input.schema)(json), Effect.mapError(() => failed("its answer is not in the shape Jive reads")));
    return Option.some(decoded);
  }

  private *required<A>(input: Request & { readonly schema: Schema.Codec<A, unknown> }): Effect.fn.Return<A, ManagementRequestFailed> {
    const answer = yield* this.ask(input);
    if (Option.isNone(answer)) return yield* Effect.fail(new ManagementRequestFailed({ purpose: input.purpose, detail: "it answered HTTP 404" }));
    return answer.value;
  }

  private get(path: string) {
    return HttpClientRequest.get(`${this.url}${path}`);
  }

  private post(path: string, body: unknown) {
    return pipe(HttpClientRequest.post(`${this.url}${path}`), HttpClientRequest.bodyJsonUnsafe(body));
  }

  *teamOfToken(token: string) {
    const details = yield* this.required({ token, purpose: "read which team the token belongs to", request: this.get("/token_details"), schema: TeamTokenDetails });
    return details.teamId;
  }

  *findProject({ token, team, slug }: { readonly token: string; readonly team: number; readonly slug: string }) {
    const request = this.get(`/teams/${team}/projects/${encodeURIComponent(slug)}`);
    return yield* this.ask<ConvexProject>({ token, purpose: `look up project "${slug}"`, request, schema: Project });
  }

  *createProject({ token, team, slug }: { readonly token: string; readonly team: number; readonly slug: string }) {
    const purpose = `create project "${slug}"`;
    const project = yield* this.required<ConvexProject>({ token, purpose, request: this.post(`/teams/${team}/create_project`, { projectName: slug }), schema: Project });
    if (project.slug !== slug) return yield* Effect.fail(new ManagementRequestFailed({ purpose, detail: `it was given another slug, and has the id ${project.id}` }));
    return project;
  }

  *productionDeployments({ token, project }: { readonly token: string; readonly project: ConvexProject }) {
    const purpose = `list the deployments of project "${project.slug}"`;
    const deployments = yield* this.required({ token, purpose, request: this.get(`/projects/${project.id}/list_deployments`), schema: Schema.Array(ListedDeployment) });
    return deployments.flatMap((deployment): ReadonlyArray<ConvexCloudDeployment> =>
      deployment.kind === "cloud" && deployment.deploymentType === "prod" ? [{ name: deployment.name, url: deployment.deploymentUrl }] : []);
  }

  *createProductionDeployment({ token, project, region }: { readonly token: string; readonly project: ConvexProject; readonly region: string }) {
    const purpose = `create a production deployment in project "${project.slug}"`;
    const request = this.post(`/projects/${project.id}/create_deployment`, { type: "prod", reference: "production", region });
    const created = yield* this.required({ token, purpose, request, schema: Deployment });
    return { name: created.name, url: created.deploymentUrl };
  }

  *createDeployKey({ token, deployment, keyName }: { readonly token: string; readonly deployment: ConvexCloudDeployment; readonly keyName: string }) {
    const purpose = `create a deploy key for ${deployment.name}`;
    const expiresAt = (yield* Clock.currentTimeMillis) + DEPLOY_KEY_LIFETIME_MS;
    const request = this.post(`/deployments/${encodeURIComponent(deployment.name)}/create_deploy_key`, { name: keyName, expiresAt, allowedActions: DEPLOY_KEY_ACTIONS });
    const { deployKey } = yield* this.required({ token, purpose, request, schema: DeployKey });
    return { deployKey, expiresAt };
  }
}

/** The Management API at `url`: Convex's own, or a test's fake. */
export const managementApiLayer = (url: string) => Layer.effect(ManagementApi, Effect.gen(function* () {
  return new ManagementApiImpl(url, yield* HttpClient.HttpClient);
}));
