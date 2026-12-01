const getServerUrlSource = `{{#if (and (eq webDeploy serverDeploy) (or (eq webDeploy "vercel") (eq webDeploy "docker")))}}
function getServerUrl(url: string) {
	const processEnv = typeof process === "undefined" ? undefined : process.env;
	if (typeof window === "undefined" && processEnv?.SERVER_URL) {
{{#if (eq webDeploy "vercel")}}
		return new URL("api", processEnv.SERVER_URL).toString().replace(/\\/$/, "");
{{else}}
		return processEnv.SERVER_URL.endsWith("/")
			? processEnv.SERVER_URL.slice(0, -1)
			: processEnv.SERVER_URL;
{{/if}}
	}

{{#if (eq webDeploy "vercel")}}
	const normalized = url.endsWith("/") ? url.slice(0, -1) : url;

	if (!normalized.startsWith("/")) {
		return normalized;
	}

	if (typeof window !== "undefined") {
		return \`\${window.location.origin}\${normalized}\`;
	}

	const vercelUrl =
		processEnv?.VERCEL_ENV === "production"
			? (processEnv?.VERCEL_PROJECT_PRODUCTION_URL ?? processEnv?.VERCEL_URL)
			: (processEnv?.VERCEL_URL ?? processEnv?.VERCEL_PROJECT_PRODUCTION_URL);
	if (vercelUrl) {
		const origin = vercelUrl.startsWith("http") ? vercelUrl : \`https://\${vercelUrl}\`;
		return \`\${origin}\${normalized}\`;
	}

	return \`http://localhost:3000\${normalized}\`;
{{else}}
	return url.endsWith("/") ? url.slice(0, -1) : url;
{{/if}}
}
{{/if}}`;

const databaseEnvLoader = `{{#if (includes addons "varlock")}}
import "varlock/auto-load";
{{else}}
import { config } from "dotenv";

config({
  path: [
    "../../apps/{{#if (eq backend "self")}}web{{else}}server{{/if}}/.env.local",
    "../../apps/{{#if (eq backend "self")}}web{{else}}server{{/if}}/.env",
  ],
  quiet: true,
});
{{/if}}`;

export const templatePartials = {
  databaseEnvLoader,
  getServerUrl: getServerUrlSource,
  getServerUrlSpaces: getServerUrlSource.replaceAll("\t", "  "),
};
