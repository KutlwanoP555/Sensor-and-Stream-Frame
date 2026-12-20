import TcpSocket from 'react-native-tcp-socket';
import {
  ControlCommand,
  createLineParser,
  encodeCommand,
  TelemetryPacket,
  SocketChunk
} from './ssfsProtocol';
import { EndpointConfig, TransportClient, TransportHandlers } from './TransportClient';

export class TcpLanTransport implements TransportClient {
  private socket: TcpSocket.Socket | null = null;
  private parser = createLineParser(() => {});

  connect(endpoint: EndpointConfig, handlers: TransportHandlers): void {
    this.disconnect();
    this.parser = createLineParser((line) => {
      try {
        const packet = JSON.parse(line) as TelemetryPacket;
        handlers.onTelemetry?.(packet, line);
      } catch (err) {
        handlers.onParseError?.(line, err);
      }
    });

    const client = TcpSocket.createConnection(
      { host: endpoint.host.trim(), port: endpoint.port },
      () => {
        handlers.onConnect?.();
      }
    );

    client.on('data', (data: SocketChunk) => {
      this.parser.push(data);
    });

    client.on('error', (err: Error) => {
      handlers.onError?.(err);
    });

    client.on('close', () => {
      this.socket = null;
      handlers.onClose?.();
    });

    this.socket = client;
  }

  send(command: ControlCommand): void {
    if (!this.socket) return;
    this.socket.write(encodeCommand(command));
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.destroy();
      this.socket = null;
    }
    this.parser.reset();
  }

  disconnectGracefully(): void {
    const socket = this.socket;
    if (!socket) return;

    this.socket = null;
    this.parser.reset();
    socket.end();
  }
}
