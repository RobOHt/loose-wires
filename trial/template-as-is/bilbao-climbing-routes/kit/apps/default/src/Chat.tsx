import * as React from 'react';
import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, type UIMessage } from 'ai';
import { HELPER_AGENT_ID } from './ids';

const BASE = `/api/taskade/agents/${HELPER_AGENT_ID}/public-conversations`;

export default function Chat() {
  const [conversationId, setConversationId] = React.useState<string | null>(null);
  const [failed, setFailed] = React.useState(false);

  const start = React.useCallback(async () => {
    setFailed(false);
    try {
      const response = await fetch(BASE, { method: 'POST', headers: { 'Content-Type': 'application/json' } });
      if (!response.ok) throw new Error(String(response.status));
      setConversationId((await response.json()).conversationId);
    } catch {
      setFailed(true);
    }
  }, []);

  return (
    <section className="rounded-lg border bg-card p-4">
      <h2 className="text-lg font-semibold">Ask the Route Helper</h2>
      {conversationId ? (
        <Conversation key={conversationId} id={conversationId} />
      ) : (
        <>
          <p className="my-2 text-sm text-muted-foreground">
            The hardest route open now, or when a route was set.
          </p>
          <button className="rounded-md border px-3 py-2 text-sm" onClick={start}>
            Start chat
          </button>
          {failed && <p role="alert" className="mt-2 text-sm text-red-700">The helper is not available right now.</p>}
        </>
      )}
    </section>
  );
}

function Conversation({ id }: { id: string }) {
  const [input, setInput] = React.useState('');
  const transport = React.useMemo(
    () =>
      new DefaultChatTransport<UIMessage>({
        api: `${BASE}/${id}/chat`,
        prepareSendMessagesRequest: ({ messages }) => ({
          body: { messages: messages.slice(-1), history: messages.slice(0, -1).slice(-20) },
        }),
      }),
    [id],
  );
  const { messages, sendMessage, status, error } = useChat({ id, transport });
  const busy = status === 'submitted' || status === 'streaming';

  function send(event: React.FormEvent) {
    event.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setInput('');
    void sendMessage({ text });
  }

  return (
    <div className="mt-2 space-y-2">
      {messages.map((message) => (
        <p key={message.id} className={`whitespace-pre-wrap text-sm ${message.role === 'user' ? 'font-medium' : ''}`}>
          {message.role === 'user' ? 'You: ' : 'Helper: '}
          {message.parts.map((part) => (part.type === 'text' ? part.text : '')).join('')}
        </p>
      ))}
      {busy && <p className="text-sm text-muted-foreground">Thinking…</p>}
      {error && <p role="alert" className="text-sm text-red-700">No answer this time. Please ask again.</p>}
      <form className="flex gap-2" onSubmit={send}>
        <input
          className="min-w-0 flex-1 rounded-md border bg-background px-3 py-2 text-sm"
          aria-label="Your question"
          placeholder="Your question"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <button className="rounded-md border px-3 py-2 text-sm" disabled={busy}>
          Send
        </button>
      </form>
    </div>
  );
}
