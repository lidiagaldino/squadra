export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const [
      { registerOTel },
      { OTLPMetricExporter },
      { PeriodicExportingMetricReader },
    ] = await Promise.all([
      import("@vercel/otel"),
      import("@opentelemetry/exporter-metrics-otlp-proto"),
      import("@opentelemetry/sdk-metrics"),
    ]);
    const auth0Domain = process.env.AUTH0_DOMAIN?.replace(/^https?:\/\//, "");
    const escapedAuth0Domain = auth0Domain?.replace(
      /[.*+?^${}()|[\]\\]/g,
      "\\$&",
    );
    const metricsEndpoint =
      process.env.OTEL_EXPORTER_OTLP_METRICS_ENDPOINT ??
      process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
    const metricsProtocol =
      process.env.OTEL_EXPORTER_OTLP_METRICS_PROTOCOL ??
      process.env.OTEL_EXPORTER_OTLP_PROTOCOL;
    const configuredExportInterval = Number(
      process.env.OTEL_METRIC_EXPORT_INTERVAL ?? "30000",
    );
    const exportIntervalMillis =
      Number.isSafeInteger(configuredExportInterval) &&
      configuredExportInterval >= 1_000
        ? configuredExportInterval
        : 30_000;
    const metricReaders =
      metricsEndpoint &&
      (!metricsProtocol || metricsProtocol === "http/protobuf")
        ? [
            new PeriodicExportingMetricReader({
              exporter: new OTLPMetricExporter({
                concurrencyLimit: 1,
                timeoutMillis: 5_000,
              }),
              exportIntervalMillis,
              exportTimeoutMillis: 5_000,
            }),
          ]
        : [];

    registerOTel({
      serviceName: process.env.OTEL_SERVICE_NAME ?? "squadra-web",
      metricReaders,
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
