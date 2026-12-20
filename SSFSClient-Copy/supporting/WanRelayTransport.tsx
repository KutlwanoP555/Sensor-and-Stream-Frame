import { TcpLanTransport } from './TcpLanTransport';
import { EndpointConfig, TransportClient, TransportHandlers } from './TransportClient';

export class WanRelayTransport implements TransportClient {
  private inner = new TcpLanTransport();

  connect(endpoint: EndpointConfig, handlers: TransportHandlers): void {
    // Phase 1/3: TCP to tunneled relay endpoint; swap internals for WSS/HTTPS in Phase 5 if needed.
    this.inner.connect(endpoint, handlers);
  }

  send(command: Parameters<TransportClient['send']>[0]): void {
    this.inner.send(command);
  }

  disconnect(): void {
    this.inner.disconnect();
  }

  disconnectGracefully(): void {
    this.inner.disconnectGracefully();
  }
}
