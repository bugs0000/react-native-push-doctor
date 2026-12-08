export declare const PREFIX: 'PD_RESULT ';
export declare const VERSION: 1;
export declare const CHUNK: number;
export interface PdMessage {
  run: string;
  seq: number;
  kind: string;
  payload: unknown;
  chunk?: number;
}
export interface PdDecoded {
  run: string;
  seq: number;
  kind: string;
  payload: unknown;
  complete: boolean;
}
export declare function encode(msg: PdMessage): string[];
export declare function decode(
  lines: Iterable<string>,
  filter?: { run?: string }
): PdDecoded[];
export declare function parseLine(line: string): {
  v: 1;
  run: string;
  seq: number;
  kind: string;
  i: number;
  n: number;
  data: string;
} | null;
