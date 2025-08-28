import { Octokit } from "octokit";
import { env } from "../env";

export const octokit = new Octokit({
  auth: env.GITHUB_AUTH_TOKEN,
});
