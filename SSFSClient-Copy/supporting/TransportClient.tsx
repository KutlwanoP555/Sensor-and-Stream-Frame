import { ControlCommand, TelemetryPacket } from './ssfsProtocol';

export interface EndpointConfig {
  host: string;
  port: number;
}

export interface TransportHandlers {
  onConnect?: () => void;
  onTelemetry?: (packet: TelemetryPacket, rawLine: string) => void;
  onParseError?: (rawLine: string, error: unknown) => void;
  onError?: (error: Error) => void;
  onClose?: () => void;
}

export interface TransportClient {
  connect(endpoint: EndpointConfig, handlers: TransportHandlers): void;
  send(command: ControlCommand): void;
  disconnect(): void;
  disconnectGracefully(): void;
}
