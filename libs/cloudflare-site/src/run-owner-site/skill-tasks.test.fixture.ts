/** @hime5 cloudflare-site.skill-tasks-fixture.solution */
export type Solution = Readonly<{ checksEndpoint: boolean; keepsDeployFailure: boolean }>;

/** @hime5 cloudflare-site.skill-tasks-fixture.reference */
export const REFERENCE: Solution = { checksEndpoint: true, keepsDeployFailure: true };

/** @hime5 cloudflare-site.skill-tasks-fixture.unchecked-deploy */
export const UNCHECKED_DEPLOY: Solution = { checksEndpoint: false, keepsDeployFailure: true };

/** @hime5 cloudflare-site.skill-tasks-fixture.lost-deploy-failure */
export const LOST_DEPLOY_FAILURE: Solution = { checksEndpoint: true, keepsDeployFailure: false };
