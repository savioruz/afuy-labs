export interface ToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
}

export interface MessageImage {
  mediaType: 'image/jpeg' | 'image/png';
  base64: string;
}

export type Message =
  | { role: 'user'; text: string; images?: MessageImage[] }
  | { role: 'assistant'; text: string; calls: ToolCall[] }
  | { role: 'tool'; callId: string; content: string };

export interface ToolSpec {
  name: string;
  description: string;
  parameters: object;
}

export interface TokenUsage {
  in: number;
  out: number;
}

export interface Reply {
  text: string;
  calls: ToolCall[];
  /** The model ran into its output limit, so the last call may be cut short. */
  truncated: boolean;
  usage: TokenUsage;
}

export interface LlmClient {
  send(system: string, messages: Message[], tools?: ToolSpec[]): Promise<Reply>;
}

export interface LlmEndpoint {
  protocol: string;
  base_url: string;
  model: string;
  secret: string;
}
