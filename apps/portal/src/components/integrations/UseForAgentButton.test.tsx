import { afterAll, afterEach, expect, spyOn, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

// DOM only for this file; RTL reads `document` on import, so load it after.
try {
	GlobalRegistrator.register();
} catch {}

const { act, cleanup, fireEvent, render, within } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { projectSettingsKeysService } = await import("@/services/projectSettingsKeys");
const { UseForAgentButton } = await import("./UseForAgentButton");

afterEach(cleanup);
afterAll(() => GlobalRegistrator.unregister());

async function until<T>(check: () => T, timeout = 2000): Promise<T> {
	const end = Date.now() + timeout;
	for (;;) {
		try {
			return check();
		} catch (e) {
			if (Date.now() > end) throw e;
			await act(() => new Promise((r) => setTimeout(r, 20)));
		}
	}
}

function setup(currentId: string) {
	const getAll = spyOn(projectSettingsKeysService, "getAll").mockResolvedValue({
		"settings.ai.agentConnectionId": currentId,
	} as never);
	const upsert = spyOn(projectSettingsKeysService, "upsert").mockResolvedValue({} as never);
	const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
	const { baseElement } = render(
		<QueryClientProvider client={client}>
			<UseForAgentButton projectId="p1" integrationId="ai-1" />
		</QueryClientProvider>,
	);
	return { view: within(baseElement), getAll, upsert };
}

test("sets the project's agent connection to this integration", async () => {
	const { view, getAll, upsert } = setup("other");
	const button = await until(() => {
		const b = view.getByRole("button", { name: /use for ai agent/i });
		expect(b.hasAttribute("disabled")).toBe(false);
		return b;
	});
	fireEvent.click(button);
	await until(() =>
		expect(upsert).toHaveBeenCalledWith("p1", {
			key: "settings.ai.agentConnectionId",
			value: "ai-1",
		}),
	);
	getAll.mockRestore();
	upsert.mockRestore();
});

test("is disabled when this integration is already the agent's", async () => {
	const { view, getAll, upsert } = setup("ai-1");
	const button = await until(() => view.getByRole("button", { name: /used by ai agent/i }));
	expect(button.hasAttribute("disabled") || button.getAttribute("aria-disabled") === "true").toBe(
		true,
	);
	getAll.mockRestore();
	upsert.mockRestore();
});
