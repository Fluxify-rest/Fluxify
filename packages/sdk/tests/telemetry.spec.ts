import { describe, expect, it } from "bun:test";
import { block, param } from "../blocks.js";
import { createTelemetry } from "../runtime.js";
import { fakeTelemetry, runBlock } from "../testing.js";

// a param of kind observability already needs the grant: the manifest refuses one without it
const traced = () =>
	block({
		name: "acme/agents/run",
		label: "Run",
		permissions: { integrations: ["observability"] },
		params: { tracing: param.integration({ kind: "observability", tags: ["traces"] }) },
		async run({ params, ctx }) {
			const tracer = await ctx.telemetry.tracer(params.tracing);
			const meter = await ctx.telemetry.meter();
			meter.createCounter("tokens").add(7, { model: "m1" });
			await ctx.span(
				"agent",
				async (span) => {
					span.setAttributes({ "gen_ai.usage.output_tokens": 7 });
					await ctx.span("tool", () => 1, { tracer });
					await ctx.span("bad", () => Promise.reject(new Error("boom")), { tracer }).catch(() => {});
				},
				{ tracer, attributes: { "gen_ai.request.model": "m1" } },
			);
			return { output: 1 };
		},
	});

describe("ctx.telemetry in runBlock", () => {
	it("sends to the project's default with no id, and keeps the run's own spans", async () => {
		const r = await runBlock(traced());
		const spans = r.telemetry.spans.map(({ name, parent, attributes, status, ended }) => ({
			name,
			parent,
			attributes,
			status: status?.code,
			ended,
		}));
		expect(spans).toEqual([
			{
				name: "agent",
				parent: undefined,
				attributes: { "gen_ai.request.model": "m1", "gen_ai.usage.output_tokens": 7 },
				status: 1,
				ended: true,
			},
			{ name: "tool", parent: "agent", attributes: {}, status: 1, ended: true },
			{ name: "bad", parent: "agent", attributes: {}, status: 2, ended: true },
		]);
		expect(r.telemetry.spans[2]!.exceptions).toHaveLength(1);
		expect(r.telemetry.metrics).toEqual([
			{ instrument: "tokens", kind: "counter", value: 7, attributes: { model: "m1" } },
		]);
		expect(r.spans.map((s) => s.name)).toEqual(["tool", "bad", "agent"]);
	});

	it("sends to a picked integration when the block was granted observability", async () => {
		const picked = fakeTelemetry();
		const r = await runBlock(traced(), {
			params: { tracing: "t1" },
			ctx: { integrations: { t1: { kind: "observability/Langfuse", client: picked } } },
		});
		expect(r.error).toBeUndefined();
		expect(picked.spans.map((s) => s.name)).toEqual(["agent", "tool", "bad"]);
		expect(r.telemetry.spans).toEqual([]);
	});

	it("refuses a picked integration the block was not granted", async () => {
		const ungranted = block({
			name: "acme/agents/run",
			label: "Run",
			run: async ({ ctx }) => ({ output: await ctx.telemetry.tracer("t1") }),
		});
		const r = await runBlock(ungranted, {
			ctx: { integrations: { t1: { kind: "observability", client: fakeTelemetry() } } },
		});
		expect(r.error?.message).toBe(
			"block acme/agents/run was not granted observability integrations; approve a version that asks for it",
		);
	});

	it("says a picked integration that cannot export traces cannot", async () => {
		const loki = { logInfo() {}, logWarn() {}, logError() {} };
		const r = await runBlock(traced(), {
			params: { tracing: "l1" },
			ctx: { integrations: { l1: { kind: "observability/Loki", client: loki } } },
		});
		expect(r.error?.message).toBe("acme/agents/run: integration 'l1' (Loki) cannot export traces");
	});
});

describe("createTelemetry", () => {
	const connection = async () => ({ variant: "x", client: undefined });

	it("hands out a no-op when the default is missing, cannot export or fails", async () => {
		for (const open of [async () => undefined, async () => ({}), () => Promise.reject(new Error("down"))]) {
			const telemetry = createTelemetry({ default: open, connection }, "acme/x/y");
			const span = (await telemetry.tracer()).startSpan("s");
			expect(span.isRecording()).toBe(false);
			(await telemetry.meter()).createCounter("c").add(1);
		}
	});

	it("names the block as the instrumentation scope", async () => {
		const scopes: unknown[] = [];
		const adapter = { tracer: (scope: string) => scopes.push(scope), meter: (scope: string) => scopes.push(scope) };
		const telemetry = createTelemetry({ default: async () => adapter, connection }, "acme/x/y");
		await telemetry.tracer();
		await telemetry.meter();
		expect(scopes).toEqual(["acme/x/y", "acme/x/y"]);
	});
});
