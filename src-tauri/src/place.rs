//! Where this Mac is. Its web view does not tell a page, so the page asks here, and the system asks the user the first time.
use objc2::{
    AllocAnyThread, DefinedClass, MainThreadMarker, MainThreadOnly, define_class, msg_send,
    rc::Retained,
    runtime::{NSObject, NSObjectProtocol, ProtocolObject},
};
use objc2_core_location::{
    CLAuthorizationStatus, CLError, CLLocation, CLLocationManager, CLLocationManagerDelegate,
    kCLLocationAccuracyKilometer,
};
use objc2_foundation::{NSArray, NSError};
use std::{cell::RefCell, sync::mpsc::Sender};

/// Latitude and longitude. Or why not: "blocked" when the user or the system does not allow it, "unknown" when it could not be found out.
pub type Answer = Result<(f64, f64), &'static str>;

struct Asked {
    tell: Sender<Answer>,
}

define_class!(
    // SAFETY: NSObject can be subclassed freely, and this class has no `Drop`.
    #[unsafe(super(NSObject))]
    #[thread_kind = MainThreadOnly]
    #[ivars = Asked]
    struct Asking;

    unsafe impl NSObjectProtocol for Asking {}

    unsafe impl CLLocationManagerDelegate for Asking {
        /// Also called once right away, with what was allowed before.
        #[unsafe(method(locationManagerDidChangeAuthorization:))]
        fn allowed(&self, manager: &CLLocationManager) {
            // SAFETY: a manager made on this thread is used on this thread.
            unsafe {
                match manager.authorizationStatus() {
                    CLAuthorizationStatus::NotDetermined => manager.requestWhenInUseAuthorization(),
                    CLAuthorizationStatus::Denied | CLAuthorizationStatus::Restricted => {
                        self.answer(Err("blocked"))
                    }
                    _ => manager.requestLocation(),
                }
            }
        }

        #[unsafe(method(locationManager:didUpdateLocations:))]
        fn found(&self, _manager: &CLLocationManager, places: &NSArray<CLLocation>) {
            if let Some(place) = places.lastObject() {
                // SAFETY: only reads two numbers.
                let at = unsafe { place.coordinate() };
                self.answer(Ok((at.latitude, at.longitude)));
            }
        }

        #[unsafe(method(locationManager:didFailWithError:))]
        fn failed(&self, _manager: &CLLocationManager, error: &NSError) {
            self.answer(Err(if error.code() == CLError::Denied.0 {
                "blocked"
            } else {
                "unknown"
            }));
        }
    }
);

impl Asking {
    fn new(tell: Sender<Answer>, main: MainThreadMarker) -> Retained<Self> {
        let this = Self::alloc(main).set_ivars(Asked { tell });
        // SAFETY: the initialiser of NSObject takes nothing.
        unsafe { msg_send![super(this), init] }
    }
    /// Nobody waits any more when an answer comes too late.
    fn answer(&self, a: Answer) {
        let _ = self.ivars().tell.send(a);
    }
}

thread_local! {
    /// The manager knows whom to tell only as long as somebody else keeps that one.
    static NOW: RefCell<Option<(Retained<CLLocationManager>, Retained<Asking>)>> = const { RefCell::new(None) };
}

/// Asks the system once. To be called on the main thread, where the answers arrive too.
pub fn ask(tell: Sender<Answer>) {
    let Some(main) = MainThreadMarker::new() else {
        return;
    };
    let asking = Asking::new(tell, main);
    // SAFETY: the manager is made and used on the main thread, and what it tells is kept in `NOW`.
    let manager = unsafe {
        let manager = CLLocationManager::init(CLLocationManager::alloc());
        manager.setDesiredAccuracy(kCLLocationAccuracyKilometer);
        manager.setDelegate(Some(ProtocolObject::from_ref(&*asking)));
        manager
    };
    NOW.set(Some((manager, asking)));
}
