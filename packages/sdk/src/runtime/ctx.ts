import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import {
	type Attributes,
	ROOT_CONTEXT,
	type Span,
	SpanStatusCode,
	trace,
} from "@opentelemetry/api";
import type { PoolOptions, SpanHandle, SpanOptions } from "../context.js";
import type { LeasedResources, ResourceLease } from "./leasedResources.js";

/** one finished `ctx.span`; `parent` is the id of the span it was opened inside */
export type SpanRecord = {
	id: string;
	name: string;
	parent?: string;
	output: unknown;
	startedAt: number;
	endedAt: number;
	outcome: "success" | "failure";
	error?: unknown;
	/** what `options.attributes` and `setAttributes` set; absent when nothing was */
	attributes?: Attributes;
};

/**
 * The innermost running `ctx.span`, so a span opened inside `fn` nests under
 * it, and the innermost exported one, which a span given a tracer nests under.
 */
const current = new AsyncLocalStorage<{ id: string; otel?: Span }>();

/** the attributes set, minus the undefined ones; undefined when none are left */
function setOnly(attributes: Attributes) {
	const kept = Object.entries(attributes).filter(([, value]) => value !== undefined);
	return kept.length ? Object.fromEntries(kept) : undefined;
}

/** an exported span's end, with the outcome `ctx.span` recorded */
function endExported(span: Span, error: unknown) {
	if (error === undefined) span.setStatus({ code: SpanStatusCode.OK });
	else {
		if (error instanceof Error) span.recordException(error);
		span.setStatus({
			code: SpanStatusCode.ERROR,
			message: String((error as Error)?.message ?? error),
		});
	}
	span.end();
}

/**
 * `ctx.span`: runs `fn` and records it, with outcome and error from whether it
 * threw (rethrown), and the attributes set on it. With no `record` and no
 * `options.tracer` it only runs `fn`. A tracer gets the span too, an extra
 * destination: the run's own record is kept either way.
 */
export function createSpan(record?: (span: SpanRecord) => void) {
	return async <T>(
		name: string,
		fn: (span: SpanHandle) => T | Promise<T>,
		options: SpanOptions = {},
	): Promise<T> => {
		const attributes: Attributes = { ...options.attributes };
		const parent = current.getStore();
		const otel = options.tracer?.startSpan(
			name,
			{ attributes: setOnly(attributes) },
			parent?.otel && trace.setSpan(ROOT_CONTEXT, parent.otel),
		);
		const handle: SpanHandle = {
			setAttributes(more) {
				Object.assign(attributes, more);
				otel?.setAttributes(more);
			},
		};
		if (!record && !otel) return fn(handle);
		const id = crypto.randomUUID();
		const startedAt = performance.now();
		const done = (output: unknown, error?: unknown) => {
			try {
				if (otel) endExported(otel, error);
				const set = setOnly(attributes);
				record?.({
					id,
					name,
					...(parent ? { parent: parent.id } : {}),
					output,
					startedAt,
					endedAt: performance.now(),
					outcome: error === undefined ? "success" : "failure",
					...(error === undefined ? {} : { error }),
					...(set ? { attributes: set } : {}),
				});
			} catch {
				// Telemetry must never change execution.
			}
		};
		try {
			const output = await current.run({ id, otel: otel ?? parent?.otel }, () => fn(handle));
			done(output);
			return output;
		} catch (error) {
			done(undefined, error ?? new Error("thrown undefined"));
			throw error;
		}
	};
}

/** object keys sorted, so equal config in a different key order is the same client */
const sortKeys = (_name: string, value: unknown) =>
	value && typeof value === "object" && !Array.isArray(value)
		? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
		: value;

/** hashed, so a secret in the key is never retained or logged */
export const fingerprint = (key: unknown) =>
	createHash("sha256")
		.update(JSON.stringify(key ?? null, sortKeys))
		.digest("hex");

/**
 * `ctx.pool` for one `run`, over the shared `pooled` clients. The slot is
 * `scope` + kind + fingerprint of the key, so a changed value is a new client.
 * Each call takes a lease that `release()` drops when `run` settles, so a
 * client never closes under a run.
 *
 * A call after `run` settled (a late `executeHandle` chain) holds its lease only
 * while `create` resolves: the run's lifetime is a bare flag with no end event,
 * so there is nothing to hold it to.
 */
export function leasePool(pooled: LeasedResources<Promise<unknown>>, scope: string[]) {
	const leases: ResourceLease<Promise<unknown>>[] = [];
	let settled = false;
	const pool = async <T>(kind: string, key: unknown, options: PoolOptions<T>): Promise<T> => {
		const slot = [...scope, kind, fingerprint(key)].join("\0");
		const lease = pooled.acquire(slot, "", {
			create: async () => options.create(key),
			destroy: async (client) => {
				let value: any;
				try {
					value = await client;
				} catch {
					return; // create failed, nothing to close
				}
				await options.destroy?.(value);
			},
			idleMs: options.idleMs,
		});
		const late = settled;
		if (!late) leases.push(lease);
		try {
			return (await lease.value) as T;
		} catch (error) {
			lease.discard(); // not cached: the next call retries
			throw error;
		} finally {
			if (late) lease.release();
		}
	};
	return {
		pool,
		release() {
			settled = true;
			for (const lease of leases) lease.release();
		},
	};
}
