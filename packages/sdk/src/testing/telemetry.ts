import {
	type Attributes,
	type Context,
	createNoopMeter,
	type Meter,
	type Span,
	type SpanOptions,
	type SpanStatus,
	TraceFlags,
	type Tracer,
	trace,
} from "@opentelemetry/api";
import type { ObservabilityAdapter } from "../integrations/observability.js";

/** one span a fake tracer started, as the test sees it */
export type FakeSpan = {
	name: string;
	attributes: Attributes;
	/** the name of the span it was started under */
	parent?: string;
	status?: SpanStatus;
	events: { name: string; attributes?: Attributes }[];
	exceptions: unknown[];
	ended: boolean;
};

/** one value a fake meter's instrument took */
export type MetricPoint = {
	instrument: string;
	kind: "counter" | "upDownCounter" | "histogram" | "gauge";
	value: number;
	attributes?: Attributes;
};

/**
 * An observability integration that records instead of exporting: what
 * `ctx.telemetry` hands out by default in `runBlock` (its result's `telemetry`),
 * and a `client` to fake a picked one (`{ kind: "observability", client: fakeTelemetry() }`).
 */
export type FakeTelemetry = Required<Pick<ObservabilityAdapter, "tracer" | "meter">> &
	ObservabilityAdapter & {
		/** every span started, in start order */
		spans: FakeSpan[];
		metrics: MetricPoint[];
	};

const hex = (length: number) =>
	Array.from({ length }, () => Math.floor(Math.random() * 16).toString(16)).join("");

export function fakeTelemetry(): FakeTelemetry {
	const spans: FakeSpan[] = [];
	const metrics: MetricPoint[] = [];
	const records = new WeakMap<Span, FakeSpan>();
	const traceId = hex(32);

	const startSpan = (name: string, options?: SpanOptions, context?: Context): Span => {
		const parentSpan = context && trace.getSpan(context);
		const parent = parentSpan && records.get(parentSpan)?.name;
		const rec: FakeSpan = {
			name,
			attributes: { ...options?.attributes },
			...(parent ? { parent } : {}),
			events: [],
			exceptions: [],
			ended: false,
		};
		spans.push(rec);
		const spanContext = { traceId, spanId: hex(16), traceFlags: TraceFlags.SAMPLED };
		/** a setter that returns the span, as the API chains them */
		const chain =
			<A extends unknown[]>(set: (...args: A) => void) =>
			(...args: A) => {
				set(...args);
				return span;
			};
		const span: Span = {
			spanContext: () => spanContext,
			setAttribute: chain((key: string, value: Attributes[string]) => {
				rec.attributes[key] = value;
			}),
			setAttributes: chain((attributes: Attributes) => {
				Object.assign(rec.attributes, attributes);
			}),
			addEvent: chain((name: string, attributes?: unknown) => {
				rec.events.push({ name, ...(attributes ? { attributes: attributes as Attributes } : {}) });
			}),
			addLink: chain(() => {}),
			addLinks: chain(() => {}),
			setStatus: chain((status: SpanStatus) => {
				rec.status = status;
			}),
			updateName: chain((next: string) => {
				rec.name = next;
			}),
			end: () => {
				rec.ended = true;
			},
			isRecording: () => !rec.ended,
			recordException: (exception) => {
				rec.exceptions.push(exception);
			},
		};
		records.set(span, rec);
		return span;
	};
	const tracer = {
		startSpan,
		// (name, fn), (name, options, fn) or (name, options, context, fn)
		startActiveSpan(name: string, ...rest: unknown[]) {
			const fn = rest.pop() as (span: Span) => unknown;
			return fn(startSpan(name, rest[0] as SpanOptions, rest[1] as Context));
		},
	} as Tracer;

	const instrument = (kind: MetricPoint["kind"]) => (name: string) => {
		const take = (value: number, attributes?: Attributes) =>
			void metrics.push({ instrument: name, kind, value, ...(attributes ? { attributes } : {}) });
		return { add: take, record: take };
	};
	// the observable instruments stay no-ops: nothing collects them in a test
	const meter: Meter = Object.assign(Object.create(createNoopMeter()), {
		createCounter: instrument("counter"),
		createUpDownCounter: instrument("upDownCounter"),
		createHistogram: instrument("histogram"),
		createGauge: instrument("gauge"),
	});

	return {
		spans,
		metrics,
		tracer: () => tracer,
		meter: () => meter,
		logInfo: () => {},
		logWarn: () => {},
		logError: () => {},
	};
}
