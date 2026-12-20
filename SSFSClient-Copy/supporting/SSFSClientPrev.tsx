import { ControlCommand, NetMode } from './ssfsProtocol';
import { TcpLanTransport } from './TcpLanTransport';
import { EndpointConfig, TransportClient, TransportHandlers } from './TransportClient';
import { WanRelayTransport } from './WanRelayTransport';

export interface ConnectionProfiles {
  LAN: EndpointConfig;
  WAN: EndpointConfig;
}

export class SSFSClient {
  private profiles: ConnectionProfiles;
  private mode: NetMode;
  private lanTransport: TransportClient = new TcpLanTransport();
  private wanTransport: TransportClient = new WanRelayTransport();
  private activeTransport: TransportClient | null = null;

  constructor(initialProfiles: ConnectionProfiles, initialMode: NetMode = 'LAN') {
    this.profiles = {
      LAN: { ...initialProfiles.LAN },
      WAN: { ...initialProfiles.WAN },
    };
    this.mode = initialMode;
  }

  getMode(): NetMode {
    return this.mode;
  }

  getEndpoint(mode: NetMode = this.mode): EndpointConfig {
    return { ...this.profiles[mode] };
  }

  setEndpoint(mode: NetMode, endpoint: EndpointConfig): void {
    this.profiles[mode] = { host: endpoint.host.trim(), port: endpoint.port };
  }

  connect(handlers: TransportHandlers): void {
    this.disconnect();
    const transport = this.mode === 'LAN' ? this.lanTransport : this.wanTransport;
    const endpoint = this.profiles[this.mode];
    this.activeTransport = transport;

    transport.connect(endpoint, {
      ...handlers,
      onError: error => {
        if (this.activeTransport === transport) {
          this.activeTransport = null;
        }
        handlers.onError?.(error);
      },
      onClose: () => {
        if (this.activeTransport === transport) {
          this.activeTransport = null;
        }
        handlers.onClose?.();
      },
      onConnect: () => {
        transport.send({ cmd: 'SET_MODE', mode: this.mode });
        handlers.onConnect?.();
      },
    });
  }

  switchMode(mode: NetMode, handlers?: TransportHandlers, reconnectIfActive = false): void {
    if (mode === this.mode) {
      return;
    }

    const activeTransport = this.activeTransport;
    if (!activeTransport) {
      this.mode = mode;
      return;
    }

    if (reconnectIfActive && handlers) {
      activeTransport.send({ cmd: 'SET_MODE', mode });
      activeTransport.disconnectGracefully();
      this.mode = mode;
      this.connect(handlers);
      return;
    }

    this.mode = mode;
    activeTransport.send({ cmd: 'SET_MODE', mode });
  }

  sendCommand(command: ControlCommand): void {
    this.activeTransport?.send(command);
  }

  disconnect(): void {
    this.lanTransport.disconnect();
    this.wanTransport.disconnect();
    this.activeTransport = null;
  }
}
