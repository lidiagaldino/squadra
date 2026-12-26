import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const telemetryMocks = vi.hoisted(() => ({
  registerOTel: vi.fn(),
  exporter: vi.fn(),
  reader: vi.fn(),
}));

vi.mock("@vercel/otel", () => ({ registerOTel: telemetryMocks.registerOTel }));
vi.mock("@opentelemetry/exporter-metrics-otlp-proto", () => ({
  OTLPMetricExporter: class {
    constructor(options: unknown) {
      telemetryMocks.exporter(options);
    }
  },
}));
vi.mock("@opentelemetry/sdk-metrics", () => ({
  PeriodicExportingMetricReader: class {
    constructor(options: unknown) {
      telemetryMocks.reader(options);
    }
  },
}));

describe("Next.js OpenTelemetry registration", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("configures bounded OTLP protobuf metrics only when an endpoint is available", async () => {
    vi.stubEnv("OTEL_EXPORTER_OTLP_ENDPOINT", "http://collector:4318");
    vi.stubEnv("OTEL_EXPORTER_OTLP_PROTOCOL", "http/protobuf");
    vi.stubEnv("OTEL_METRIC_EXPORT_INTERVAL", "5000");

    const { register } = await import("./instrumentation");
    await register();

    expect(telemetryMocks.exporter).toHaveBeenCalledWith({
      concurrencyLimit: 1,
      timeoutMillis: 5_000,
    });
    expect(telemetryMocks.reader).toHaveBeenCalledWith({
      exporter: expect.any(Object),
      exportIntervalMillis: 5_000,
      exportTimeoutMillis: 5_000,
    });
    expect(telemetryMocks.registerOTel).toHaveBeenCalledWith(
      expect.objectContaining({ metricReaders: [expect.any(Object)] }),
    );
  });

  it("does not enable the HTTP exporter for unsupported protocols", async () => {
    vi.stubEnv("OTEL_EXPORTER_OTLP_ENDPOINT", "http://collector:4317");
    vi.stubEnv("OTEL_EXPORTER_OTLP_PROTOCOL", "grpc");

    const { register } = await import("./instrumentation");
    await register();

    expect(telemetryMocks.exporter).not.toHaveBeenCalled();
    expect(telemetryMocks.registerOTel).toHaveBeenCalledWith(
      expect.objectContaining({ metricReaders: [] }),
    );
  });

  it("does not initialize telemetry in non-Node runtimes", async () => {
    vi.stubEnv("NEXT_RUNTIME", "edge");

    const { register } = await import("./instrumentation");
    await register();

    expect(telemetryMocks.registerOTel).not.toHaveBeenCalled();
  });
});
