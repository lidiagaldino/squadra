export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { registerOTel } = await import("@vercel/otel");

    registerOTel({
      serviceName: "squadra-web",
      instrumentationConfig: {
        fetch: {
          propagateContextUrls: [
            process.env.SQUADRA_API_URL ?? "http://localhost:8081",
          ],
        },
      },
    });
  }
}
