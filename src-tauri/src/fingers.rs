//! What two fingers do on the trackpad of a Mac. A page is only told how far they moved, late when it is busy, and it goes on for a while
//! after they are gone. With this a page of the mushaf knows when they come down, follows each of their moves, and is let go when they are.
use block2::RcBlock;
use objc2_app_kit::{NSEvent, NSEventMask, NSEventPhase};
use std::{
    cell::RefCell,
    collections::VecDeque,
    ptr::NonNull,
    sync::atomic::{AtomicBool, Ordering},
};
use tauri::WebviewWindow;

/// Whether there is a page now that wants to know.
static WANTED: AtomicBool = AtomicBool::new(false);
/// What they did in the last so many seconds tells how fast they were.
const LATELY: f64 = 0.06;

#[tauri::command]
pub fn fingers(on: bool) {
    WANTED.store(on, Ordering::Relaxed);
}

/// Tells the page, as events with the name “fingers” (`Told` in `src/ui/push.ts`). This goes on for as long as the app runs.
pub fn watch(window: WebviewWindow) {
    // When they moved, and how far to the side.
    let moves = RefCell::new(VecDeque::<(f64, f64)>::new());
    let seen = RcBlock::new(move |event: NonNull<NSEvent>| -> *mut NSEvent {
        if WANTED.load(Ordering::Relaxed) {
            // SAFETY: the system hands over an event that lives at least until this returns.
            for told in tell(unsafe { event.as_ref() }, &mut moves.borrow_mut(), &window) {
                // Without it the page finds out by itself, a little later.
                let _ = window.eval(format!(
                    "dispatchEvent(new CustomEvent('fingers', {{ detail: {told} }}))"
                ));
            }
        }
        event.as_ptr()
    });
    // SAFETY: the event is handed on as it came.
    let watching = unsafe {
        NSEvent::addLocalMonitorForEventsMatchingMask_handler(NSEventMask::ScrollWheel, &seen)
    };
    // Letting go of it would end it.
    std::mem::forget(watching);
}

fn tell(event: &NSEvent, moves: &mut VecDeque<(f64, f64)>, window: &WebviewWindow) -> Vec<String> {
    let (phase, rolls, now) = (event.phase(), event.momentumPhase(), event.timestamp());
    // They are gone, and it only rolls on.
    if rolls == NSEventPhase::Began {
        return vec!["{ is: 'rolls' }".into()];
    } else if rolls == NSEventPhase::Ended || rolls == NSEventPhase::Cancelled {
        return vec!["{ is: 'rests' }".into()];
    } else if rolls != NSEventPhase::None || phase == NSEventPhase::None {
        return vec![]; // a wheel has no phases
    }
    let mut told = vec![];
    if phase == NSEventPhase::Began {
        moves.clear();
        // The system counts from the lower edge.
        let (at, tall) = (event.locationInWindow(), height(window));
        told.push(format!(
            "{{ is: 'down', x: {:.1}, y: {:.1} }}",
            at.x,
            tall - at.y
        ));
    }
    let (dx, dy) = (event.scrollingDeltaX(), event.scrollingDeltaY());
    if dx != 0.0 || dy != 0.0 {
        moves.push_back((now, dx));
        told.push(format!("{{ is: 'move', dx: {dx:.2}, dy: {dy:.2} }}"));
    }
    while moves.front().is_some_and(|m| now - m.0 > LATELY) {
        moves.pop_front();
    }
    if phase == NSEventPhase::Ended || phase == NSEventPhase::Cancelled {
        // Pixels for each millisecond. Fingers that rested before they were lifted have no speed.
        let way: f64 = moves.iter().skip(1).map(|m| m.1).sum();
        let time = moves
            .front()
            .zip(moves.back())
            .map_or(0.0, |(a, b)| (b.0 - a.0) * 1000.0);
        let speed = if phase == NSEventPhase::Ended && time > 0.0 {
            way / time
        } else {
            0.0
        };
        told.push(format!("{{ is: 'up', speed: {speed:.3} }}"));
    }
    told
}

/// How high the page is, in its own pixels.
fn height(window: &WebviewWindow) -> f64 {
    window
        .inner_size()
        .ok()
        .zip(window.scale_factor().ok())
        .map_or(0.0, |(size, scale)| f64::from(size.height) / scale)
}
