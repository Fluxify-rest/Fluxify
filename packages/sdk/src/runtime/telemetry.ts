import { createNoopMeter, ProxyTracerProvider } from "@opentelemetry/api";
import type { TelemetryContext } from "../context.js";

type Signal = "traces" | "metrics";
type Maker = (scope: string) => unknown;

/** a fresh proxy provider has no delegate, so its tracer is a no-op whatever is registered globally */
const NOOP_TRACER = new ProxyTracerProvider().getTracer("fluxify");
const NOOP_METER = createNoopMeter();

/** What the runtime and the test harness hand `createTelemetry`. */
export type TelemetrySource = {
	/** the project's destination for `signal` (an observability adapter); undefined when it has none */
	default(signal: Signal): Promise<unknown>;
	/** an integration by id, through the block's grants (`ctx.integrations.connection`) */
	connection(id: string): Promise<{ variant: string; client: unknown }>;
};

const makerOf = (client: unknown, signal: Signal) => {
	const make = (client as Record<string, unknown> | undefined)?.[
		signal === "traces" ? "tracer" : "meter"
	];
	return typeof make === "function" ? (make.bind(client) as Maker) : undefined;
};

/**
 * `ctx.telemetry`. The default never throws: no destination, one that cannot
 * export the signal, or one that fails to open all give a no-op. A picked
 * integration throws instead, so a misconfigured field is seen. `scope` is the
 * instrumentation scope, the block's type.
 */
export function createTelemetry(source: TelemetrySource, scope: string): TelemetryContext {
	const open = async (signal: Signal, id: string | undefined) => {
		if (id) {
			const { variant, client } = await source.connection(id);
			const make = makerOf(client, signal);
			if (!make)
				throw new Error(`${scope}: integration '${id}' (${variant}) cannot export ${signal}`);
			return make(scope);
		}
		try {
			return makerOf(await source.default(signal), signal)?.(scope);
		} catch {
			return undefined;
		}
	};
	return {
		tracer: async (id) => ((await open("traces", id)) ?? NOOP_TRACER) as never,
		meter: async (id) => ((await open("metrics", id)) ?? NOOP_METER) as never,
	};
}
