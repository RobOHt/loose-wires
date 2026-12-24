import * as React from 'react';
import { AGENT_ID } from './config';

const BASE = `/api/taskade/agents/${AGENT_ID}/public-conversations`;

interface Message {
  from: 'you' | 'helper';
  text: string;
}

export default function Helper() {
  const [messages, setMessages] = React.useState<Message[]>([]);
  const [input, setInput] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const conversation = React.useRef<string | null>(null);
  const stream = React.useRef<EventSource | null>(null);

  React.useEffect(() => () => stream.current?.close(), []);

  function fail() {
    stream.current?.close();
    conversation.current = null;
    setBusy(false);
    setError('The helper did not answer. Please try again.');
  }

  async function connect(): Promise<string> {
    if (conversation.current) return conversation.current;
    const response = await fetch(BASE, { method: 'POST' });
    if (!response.ok) throw new Error('no conversation');
    const { conversationId } = await response.json();
    const source = new EventSource(`${BASE}/${conversationId}/stream`);
    source.onmessage = (event) => {
      let data: any;
      try {
        data = JSON.parse(event.data);
      } catch {
        return;
      }
      if (data.type === 'start') setMessages((all) => [...all, { from: 'helper', text: '' }]);
      if (data.type === 'text-delta') {
        setMessages((all) => {
          const last = all[all.length - 1];
          if (last?.from !== 'helper') return [...all, { from: 'helper', text: data.delta }];
          return [...all.slice(0, -1), { from: 'helper', text: last.text + data.delta }];
        });
      }
      if (data.type === 'finish') setBusy(false);
      if (data.type === 'error') fail();
    };
    source.onerror = () => {
      // The browser reconnects by itself unless the stream is closed for good.
      if (source.readyState === EventSource.CLOSED) fail();
    };
    stream.current = source;
    conversation.current = conversationId;
    return conversationId;
  }

  async function send(event: React.FormEvent) {
    event.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setInput('');
    setError('');
    setBusy(true);
    setMessages((all) => [...all, { from: 'you', text }]);
    try {
      const id = await connect();
      const response = await fetch(`${BASE}/${id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      if (!response.ok) throw new Error('not sent');
    } catch {
      fail();
    }
  }

  return (
    <section className="rounded-lg border p-4">
      <h2 className="text-lg font-semibold">Ask the Shelf Helper</h2>
      <p className="text-sm text-muted-foreground">For the Saturday crew: "Do we own a tile saw?" or "What's in bin 15?"</p>
      <div className="mt-3 max-h-80 space-y-2 overflow-y-auto" aria-live="polite">
        {messages.map((message, index) => (
          <p key={index} className="whitespace-pre-wrap text-sm">
            <strong>{message.from === 'you' ? 'You' : 'Helper'}: </strong>
            {message.text}
          </p>
        ))}
      </div>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      <form onSubmit={send} className="mt-3 flex gap-2">
        <input
          className="min-w-0 flex-1 rounded-md border bg-background px-3 py-2"
          aria-label="Your question"
          value={input}
          onChange={(event) => setInput(event.target.value)}
        />
        <button className="rounded-md bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50" disabled={busy}>
          {busy ? 'Thinking…' : 'Ask'}
        </button>
      </form>
    </section>
  );
}
