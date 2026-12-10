import { describe, expect, it, mock } from "bun:test";

mock.module("../../../db", () => ({ db: {} }));

import { integrationParamProblem, integrationValueProblem } from "../paramCheck";

const owner = { label: "block acme/x/step", granted: ["kv"] };
const param = { type: "integration", kind: "kv" } as const;

describe("integrationValueProblem", () => {
	// not a uuid: the lookup answers without a query
	it("refuses an id naming nothing in the project", async () => {
		expect(await integrationValueProblem(owner, param, "nope", "p1")).toBe(
			"no integration nope in this project",
		);
	});

	it("lets it pass when the id may come from another project", async () => {
		expect(await integrationValueProblem(owner, param, "nope", "p1", undefined, true)).toBeUndefined();
	});
});

describe("integrationParamProblem: tags (#1171)", () => {
	const tracing = { type: "integration", kind: "observability", tags: ["traces"] } as const;
	const granted = { label: "block acme/agents/run", granted: ["observability"] };
	const found = (variant: string, tags: string[]) => ({ name: "otel", group: "observability", variant, tags });

	it("takes an integration whose variant has every tag", () => {
		expect(integrationParamProblem(granted, tracing, found("Open Telemetry", ["logs", "traces"]))).toBeUndefined();
	});

	it("refuses one missing a tag, naming the tags it takes", () => {
		expect(integrationParamProblem(granted, tracing, found("Loki", ["logs"]))).toBe(
			'integration "otel" is Loki; this field takes only integrations tagged traces',
		);
	});
});
