import net from 'node:net';
import tls from 'node:tls';

export interface SocketAddress {
  hostname: string;
  port: number;
}

export interface SocketOptions {
  secureTransport?: 'on' | 'off' | 'starttls';
}

/**
 * Node.js shim for Cloudflare Worker `cloudflare:sockets` `connect()` API.
 * Used only by `worker/nodeAdapter.ts` when running on AWS EC2 / Lightsail.
 */
export function connect(address: SocketAddress, options?: SocketOptions) {
  const secure = options?.secureTransport === 'on';
  const rawSocket: net.Socket | tls.TLSSocket = secure
    ? tls.connect({
        host: address.hostname,
        port: address.port,
        servername: address.hostname,
      })
    : net.connect({
        host: address.hostname,
        port: address.port,
      });

  const readable = new ReadableStream<Uint8Array>({
    start(controller) {
      rawSocket.on('data', (chunk: Buffer) => {
        controller.enqueue(new Uint8Array(chunk));
      });
      rawSocket.on('end', () => {
        try {
          controller.close();
        } catch {
          // Ignore already closed stream
        }
      });
      rawSocket.on('error', (err) => {
        try {
          controller.error(err);
        } catch {
          // Ignore already closed stream
        }
      });
    },
    cancel() {
      rawSocket.destroy();
    },
  });

  const writable = new WritableStream<Uint8Array>({
    write(chunk) {
      return new Promise<void>((resolve, reject) => {
        rawSocket.write(Buffer.from(chunk), (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    },
    close() {
      return new Promise<void>((resolve) => {
        rawSocket.end(() => resolve());
      });
    },
    abort() {
      rawSocket.destroy();
    },
  });

  return {
    readable,
    writable,
    close: async () => {
      rawSocket.destroy();
    },
  };
}
