// An iPhone asks what a page uses sound for. Without an answer, the switch at its side mutes the user's own recordings, but not the
// reciters. And while a page only plays something, it gets no microphone, so that has to be said before the microphone is asked for.
type Use = 'auto' | 'playback' | 'play-and-record';
const session = typeof navigator === 'undefined' ? undefined : (navigator as { audioSession?: { type: Use } }).audioSession;
export function soundFor(use: Use) { if (session) try { session.type = use; } catch { /* then the phone decides */ } }
