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

const aiImports = `import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { convertToModelMessages, {{#if (eq backend "express")}}pipeUIMessageStreamToResponse{{else}}createUIMessageStreamResponse{{/if}}, streamText, toUIMessageStream, type UIMessage } from "ai";
{{#if (usesAiDevTools this)}}
import { DevToolsTelemetry } from "@ai-sdk/devtools";
{{/if}}
{{#if (eq backend "self")}}
{{#if (and (includes frontend "nuxt") (eq webDeploy "cloudflare"))}}
import type { CloudflareEnv } from "../../src/env.server";
{{else if (includes frontend "nuxt")}}
import { ENV } from "../../src/env.server";
{{else}}
import { ENV } from "../../../env.server";
{{/if}}
{{/if}}
`;

const aiStream = `{{#if (and (eq backend "self") (includes frontend "nuxt") (eq webDeploy "cloudflare"))}}
const ENV = (event.context.cloudflare as { env: CloudflareEnv }).env;
{{/if}}
const google = createGoogleGenerativeAI({ apiKey: ENV.GOOGLE_GENERATIVE_AI_API_KEY });
const model = google("gemini-3.5-flash-lite");
{{#if (usesAiDevTools this)}}
const integrations = process.env.NODE_ENV === "development" ? [DevToolsTelemetry()] : [];
{{/if}}
const result = streamText({
  model,
  messages: await convertToModelMessages(messages),
{{#if signal}}
  abortSignal: {{{signal}}},
{{/if}}
{{#if (usesAiDevTools this)}}
  telemetry: { integrations },
{{/if}}
});

{{#if (eq backend "express")}}
pipeUIMessageStreamToResponse({
  response: res,
{{else}}
return createUIMessageStreamResponse({
{{/if}}
  stream: toUIMessageStream({ stream: result.stream }),
});
`;

const convexAuthMetro = `{{#if (and (eq backend "convex") (eq auth "better-auth"))}}
// Convex's auth client imports Better Auth cookies. Hermes needs the browser
// implementation of async_hooks because the default entry imports node:async_hooks.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === "@better-auth/core/async_hooks" && (platform === "ios" || platform === "android")) {
    return context.resolveRequest(
      { ...context, unstable_conditionNames: ["browser"] },
      moduleName,
      platform,
    );
  }
  return context.resolveRequest(context, moduleName, platform);
};
{{/if}}`;

export const templatePartials = {
  convexAuthMetro,
  aiImports,
  aiStream,
  getServerUrl: getServerUrlSource,
  getServerUrlSpaces: getServerUrlSource.replaceAll("\t", "  "),
};
