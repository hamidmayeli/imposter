// Temporary: checks that real phones can connect. Removed at the end of Task 1.
import { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { openGuest, openHost } from '../multiplayer/transport';

type Message = { type: 'hit' } | { type: 'echo' | 'reply'; at: number };

export default function NetTest() {
  const room = new URLSearchParams(window.location.search).get('room');
  const [status, setStatus] = useState('starting…');
  const [roomId, setRoomId] = useState('');
  const [online, setOnline] = useState<string[]>([]);
  const [received, setReceived] = useState(0);
  const [roundTrip, setRoundTrip] = useState<number>();
  const [log, setLog] = useState<string[]>([]);
  const sendAll = useRef<(message: Message) => void>(() => {});

  useEffect(() => {
    const started = Date.now();
    const note = (text: string) => {
      setStatus(text);
      setLog(lines => [`${((Date.now() - started) / 1000).toFixed(1)} s  ${text}`, ...lines].slice(0, 30));
    };
    const receive = (data: unknown, reply: (message: Message) => void) => {
      const message = data as Message;
      if (message.type === 'hit') setReceived(n => n + 1);
      if (message.type === 'echo') reply({ type: 'reply', at: message.at });
      if (message.type === 'reply') setRoundTrip(Date.now() - message.at);
    };

    if (room) {
      const guest = openGuest(room, {
        onOpen: () => note('connected'),
        onMessage: data => receive(data, guestSend),
        onClose: () => note('connection lost'),
        onError: error => note(`failed: ${error}`),
      });
      const guestSend = (message: Message) => guest.send(message);
      sendAll.current = guestSend;
      return () => guest.close();
    }

    const ids = new Set<string>();
    const host = openHost({
      onReady: id => { setRoomId(id); note('room open'); },
      onMessage: (id, data) => {
        if (!ids.has(id)) {
          ids.add(id);
          setOnline([...ids]);
          note(`${id.slice(-4)} joined`);
        }
        receive(data, message => host.send(id, message));
      },
      onClose: id => {
        ids.delete(id);
        setOnline([...ids]);
        note(`${id.slice(-4)} offline`);
      },
      onError: error => note(`failed: ${error}`),
    });
    sendAll.current = message => ids.forEach(id => host.send(id, message));
    return () => host.destroy();
  }, [room]);

  // Measures the round trip, and tells the host that this phone is here
  useEffect(() => {
    const id = setInterval(() => sendAll.current({ type: 'echo', at: Date.now() }), 1000);
    return () => clearInterval(id);
  }, []);

  const url = `${window.location.origin}/?net-test&room=${roomId}`;
  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 p-4">
      <h1>Connection test: {room ? 'guest' : 'host'}</h1>
      <p role="status">{status}</p>
      {roomId && (
        <>
          <QRCodeSVG value={url} size={260} marginSize={4} />
          <a href={url} className="break-all">{url}</a>
          <p>Phones online: {online.length}</p>
        </>
      )}
      <p>Messages received: {received}</p>
      <p>Round trip: {roundTrip === undefined ? '-' : `${roundTrip} ms`}</p>
      <button type="button" className="btn btn-lg" onClick={() => sendAll.current({ type: 'hit' })}>Send</button>
      <pre className="text-xs">{log.join('\n')}</pre>
    </main>
  );
}
