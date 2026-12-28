import type { MensagemCliente, MensagemServidor } from '@jogo/shared';

/** Conexão WebSocket com reconexão automática. */
export class Rede {
  private ws: WebSocket | null = null;
  private fechada = false;
  private espera = 500;
  private temporizador = 0;

  constructor(
    private readonly aoAbrir: () => void,
    private readonly aoReceber: (m: MensagemServidor) => void,
    private readonly aoCair: () => void,
  ) {
    this.conectar();
  }

  enviar(m: MensagemCliente): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }

  fechar(): void {
    this.fechada = true;
    clearTimeout(this.temporizador);
    this.ws?.close();
  }

  private conectar(): void {
    const protocolo = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${protocolo}://${location.host}/ws`);
    this.ws = ws;
    ws.onopen = () => {
      this.espera = 500;
      this.aoAbrir();
    };
    ws.onmessage = (ev) => this.aoReceber(JSON.parse(ev.data));
    ws.onclose = () => {
      if (this.fechada) return;
      this.aoCair();
      this.temporizador = window.setTimeout(() => this.conectar(), this.espera);
      this.espera = Math.min(this.espera * 2, 8000);
    };
  }
}
