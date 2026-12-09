import { Button, toast } from "@fluxify/components";
import type { RequestBodySchema } from "@fluxify/server/src/api/v1/projects/settings/keys/upsert/dto";
import { TbCheck, TbSparkles } from "react-icons/tb";
import { showErrorNotification } from "@/lib/errorNotifier";
import { projectSettingsKeysQuery } from "@/query/projectSettingsKeysQuery";

const KEY = "settings.ai.agentConnectionId";

/** Makes this AI integration the one the project's agents run on, without a trip to project settings (#1169). */
export function UseForAgentButton({
	projectId,
	integrationId,
}: {
	projectId: string;
	integrationId: string;
}) {
	const settings = projectSettingsKeysQuery.getAll.useQuery(projectId);
	const upsert = projectSettingsKeysQuery.upsert.useMutation(projectId);
	const current = (settings.data as Record<string, string> | undefined)?.[KEY];
	const inUse = current === integrationId;

	return (
		<Button
			variant="outline"
			size="sm"
			isDisabled={settings.isLoading || inUse}
			isPending={upsert.isPending}
			onPress={() =>
				upsert.mutate({ key: KEY, value: integrationId } as RequestBodySchema, {
					onSuccess: () => toast.success("AI agent now uses this integration"),
					onError: (e) => showErrorNotification(e as Error),
				})
			}
		>
			{inUse ? <TbCheck size={14} /> : <TbSparkles size={14} />}
			{inUse ? "Used by AI agent" : "Use for AI agent"}
		</Button>
	);
}
