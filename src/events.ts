import { EventEmitter } from 'events';
import type { NormalizedMessage } from './adapters/types.js';

export class BridgeEventBus extends EventEmitter {
  emitMessage(msg: NormalizedMessage): void {
    this.emit('message', msg);
  }

  onMessage(handler: (msg: NormalizedMessage) => void): this {
    return this.on('message', handler);
  }
}

export const eventBus = new BridgeEventBus();
