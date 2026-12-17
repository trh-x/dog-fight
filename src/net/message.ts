import type { Input } from '../sim/types';

/** Everything one side tells the other, every tick. Frames are -1 for "none yet". */
export interface Message {
  /** The sender's current frame, and how far ahead it thinks it is, for keeping the clocks together. */
  frame: number;
  ahead: number;
  /** The last of the receiver's inputs that the sender has, with none missing before it. */
  ack: number;
  /** A checksum of the state at the start of a frame that can no longer change. */
  checkFrame: number;
  checksum: number;
  /** Inputs for consecutive frames, starting at `start`. */
  start: number;
  inputs: Input[];
}

const HEADER = 22;
/** `ahead` is sent in sixteenths of a frame. */
const AHEAD_SCALE = 16;

export function encode(m: Message): Uint8Array {
  const bytes = new Uint8Array(HEADER + m.inputs.length);
  const view = new DataView(bytes.buffer);
  view.setInt32(0, m.frame);
  view.setInt16(4, Math.max(-32768, Math.min(32767, Math.round(m.ahead * AHEAD_SCALE))));
  view.setInt32(6, m.ack);
  view.setInt32(10, m.checkFrame);
  view.setUint32(14, m.checksum);
  view.setInt32(18, m.start);
  bytes.set(m.inputs, HEADER);
  return bytes;
}

/** Returns null for anything that can't be one of ours. */
export function decode(bytes: Uint8Array): Message | null {
  if (bytes.length < HEADER) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const message: Message = {
    frame: view.getInt32(0),
    ahead: view.getInt16(4) / AHEAD_SCALE,
    ack: view.getInt32(6),
    checkFrame: view.getInt32(10),
    checksum: view.getUint32(14),
    start: view.getInt32(18),
    inputs: [...bytes.subarray(HEADER)],
  };
  return message.frame < 0 || message.ack < -1 || message.checkFrame < -1 || message.start < 0 ? null : message;
}
