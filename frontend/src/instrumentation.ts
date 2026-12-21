export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { registerOTel } = await import("@vercel/otel");
    const auth0Domain = process.env.AUTH0_DOMAIN?.replace(/^https?:\/\//, "");
    const escapedAuth0Domain = auth0Domain?.replace(
      /[.*+?^${}()|[\]\\]/g,
      "\\$&",
    );

    registerOTel({
      serviceName: process.env.OTEL_SERVICE_NAME ?? "squadra-web",
      instrumentationConfig: {
        fetch: {
          propagateContextUrls: [
            process.env.SQUADRA_API_URL ?? "http://localhost:8081",
          ],
          ignoreUrls: escapedAuth0Domain
            ? [new RegExp(`^https?://${escapedAuth0Domain}(?::\\d+)?(?:/|$)`)]
            : [],
        },
      },
    });
  }
}
