// The tool loop every agent runs in. Agents are short-lived and own one small result, so
// their whole conversation fits the context and nothing has to be compacted away.
import { AppError, messageOf } from '../../shared/errors.ts';
import { t } from '../../shared/i18n.ts';
import type { LlmClient, Message, ToolCall } from '../llm/model.ts';
import type { AgentTool, ToolOutcome } from './model.ts';

/** Replies without a tool call before the agent is given up. */
const MAX_IDLE = 3;

export interface AgentRun {
  name: string;
  client: LlmClient;
  system: string;
  task: string;
  tools: AgentTool[];
  maxTurns: number;
  log: (line: string) => void;
  shouldAbort: () => boolean;
}

/** Returns true when a tool declared the job finished, false when the agent ran out of turns. */
export async function runAgent({ name, client, system, task, tools, maxTurns, log, shouldAbort }: AgentRun): Promise<boolean> {
  const specs = tools.map(({ name: tool, description, parameters }) => ({ name: tool, description, parameters }));
  const messages: Message[] = [{ role: 'user', text: task }];

  const run = async (call: ToolCall): Promise<ToolOutcome> => {
    const tool = tools.find((item) => item.name === call.name);
    if (!tool) return { content: `Unknown tool ${call.name}. Available: ${specs.map((spec) => spec.name).join(', ')}.` };
    try {
      return await tool.run(call.input);
    } catch (error) {
      return { content: `${call.name} failed: ${messageOf(error)}` };
    }
  };

  let idle = 0;
  for (let turn = 1; turn <= maxTurns; turn += 1) {
    if (shouldAbort()) throw new AppError('errors.llm.cancelled');
    const reply = await client.send(system, messages, specs);
    messages.push({ role: 'assistant', text: reply.text, calls: reply.calls });

    if (!reply.calls.length) {
      idle += 1;
      if (idle >= MAX_IDLE) return false;
      const nudge = reply.truncated
        ? 'Your reply hit the output limit before any tool call. Send the tool call right away, with a shorter result.'
        : `Nothing happens without a tool call. Use ${specs.at(-1)?.name} or another tool now.`;
      messages.push({ role: 'user', text: nudge });
      continue;
    }
    idle = 0;

    const cut = 'The output limit cut this call off, so nothing was saved. Send it again, clearly shorter.';
    const parallel = reply.calls.every((call) => tools.find((tool) => tool.name === call.name)?.readOnly);
    const outcomes: ToolOutcome[] = [];
    if (reply.truncated) outcomes.push(...reply.calls.map(() => ({ content: cut })));
    else if (parallel) outcomes.push(...(await Promise.all(reply.calls.map(run))));
    else for (const call of reply.calls) outcomes.push(await run(call));

    reply.calls.forEach((call, index) => messages.push({ role: 'tool', callId: call.id, content: outcomes[index].content }));
    log(t('logs.agent.turn', { name, turn, tools: reply.calls.map((call) => call.name).join(', ') }));
    if (outcomes.some((outcome) => outcome.finished)) return true;
  }
  return false;
}
