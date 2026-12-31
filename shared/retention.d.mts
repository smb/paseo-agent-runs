export type KeepMode = "now" | "timed" | "forever";
export declare const KEEP_MODES: readonly ["now", "timed", "forever"];
export declare const DEFAULT_KEEP_MINUTES: number;
export declare const MIN_KEEP_MINUTES: number;
export declare const MAX_KEEP_MINUTES: number;
export declare function parseMinutes(text: string): number | null;
export declare function stepMinutes(minutes: number, direction: 1 | -1): number;
export declare function keepMilliseconds(values: { keepMode: KeepMode; keepMinutes: number }): number;
export declare function migrateSettings(values: unknown): { keepMinutes?: number };
