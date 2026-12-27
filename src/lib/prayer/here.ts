// Where this device is. It is only asked when somebody presses the button for it, and the answer stays on the device.
import { call, mayLocate, native, SYSTEM } from '../native.ts';

/** Why there is no answer: the system keeps it back, or this browser does, or it could not be found out. */
export type Lost = 'system' | 'browser' | 'unknown';
/** A kilometre is near enough. */
const near = (x: number) => Math.round(x * 100) / 100;

export async function whereAmI(): Promise<{ lat: number; lon: number } | Lost> {
  // A Mac does not tell the page in the window of an app. There, the app asks the system itself.
  if (native && SYSTEM === 'mac') return call<[number, number]>('place').then(([lat, lon]) => ({ lat: near(lat), lon: near(lon) }), (e) => (e === 'blocked' ? 'system' : 'unknown'));
  if (!('geolocation' in navigator) || !isSecureContext) return 'unknown';
  if (!(await mayLocate())) return 'system';
  return new Promise((ok) => navigator.geolocation.getCurrentPosition(
    ({ coords: c }) => ok({ lat: near(c.latitude), lon: near(c.longitude) }),
    // A browser that may ask, and still gets nothing, is itself blocked by the system.
    async (e) => ok(e.code !== e.PERMISSION_DENIED ? 'unknown' : native || (await navigator.permissions?.query({ name: 'geolocation' }).catch(() => null))?.state === 'granted' ? 'system' : 'browser'),
    { timeout: 12_000, maximumAge: 3_600_000 },
  ));
}
