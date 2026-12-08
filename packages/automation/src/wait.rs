//! What the automation tool's requests wait for, as tasks on the event loop
//! (automation.rs): a change, which whatever changes what a request may wait on
//! says (`Changes::changed`), the compositor, the app's log and its exit; or
//! a time (`Sleep`). A request that waits checks what it waits for, and
//! waits for the next change, or until its time is up, then checks again.

use std::cell::{Cell, RefCell};
use std::future::Future;
use std::pin::Pin;
use std::rc::Rc;
use std::task::{Context, Poll, Waker};
use std::time::Duration;

use calloop::timer::{TimeoutAction, Timer};
use calloop::{LoopHandle, RegistrationToken};

/// Wakes the requests that wait for a change.
#[derive(Default)]
pub struct Changes {
    /// How many changes there were.
    count: Cell<u64>,
    waiting: RefCell<Vec<Waker>>,
}

impl Changes {
    /// Says something changed: wakes every request waiting for a change.
    pub fn changed(&self) {
        self.count.set(self.count.get() + 1);
        for waker in self.waiting.take() {
            waker.wake();
        }
    }

    /// The next change.
    pub fn next(&self) -> NextChange<'_> {
        NextChange {
            changes: self,
            seen: self.count.get(),
        }
    }
}

/// The next change after the count `seen`.
pub struct NextChange<'a> {
    changes: &'a Changes,
    seen: u64,
}

impl Future for NextChange<'_> {
    type Output = ();

    fn poll(self: Pin<&mut Self>, context: &mut Context<'_>) -> Poll<()> {
        if self.changes.count.get() != self.seen {
            return Poll::Ready(());
        }
        self.changes
            .waiting
            .borrow_mut()
            .push(context.waker().clone());
        Poll::Pending
    }
}

/// A time to wait, on a timer on the event loop, which goes once the wait
/// is over or dropped.
pub struct Sleep<Data: 'static> {
    handle: LoopHandle<'static, Data>,
    timer: Option<RegistrationToken>,
    shared: Rc<Woken>,
}

#[derive(Default)]
struct Woken {
    over: Cell<bool>,
    waker: RefCell<Option<Waker>>,
}

impl<Data> Sleep<Data> {
    /// Waits `duration`, on `handle`'s loop.
    pub fn new(handle: &LoopHandle<'static, Data>, duration: Duration) -> Self {
        let shared = Rc::new(Woken::default());
        let woken = shared.clone();
        let timer = handle
            .insert_source(Timer::from_duration(duration), move |_, (), _| {
                woken.over.set(true);
                if let Some(waker) = woken.waker.take() {
                    waker.wake();
                }
                TimeoutAction::Drop
            })
            .inspect_err(|error| {
                eprintln!("rngtk-automation: a wait has no timer: {}", error.error);
            })
            .ok();
        // Without a timer, the wait is over at once rather than never.
        shared.over.set(timer.is_none());
        Self {
            handle: handle.clone(),
            timer,
            shared,
        }
    }
}

impl<Data> Future for Sleep<Data> {
    type Output = ();

    fn poll(self: Pin<&mut Self>, context: &mut Context<'_>) -> Poll<()> {
        if self.shared.over.get() {
            return Poll::Ready(());
        }
        *self.shared.waker.borrow_mut() = Some(context.waker().clone());
        Poll::Pending
    }
}

impl<Data> Drop for Sleep<Data> {
    fn drop(&mut self) {
        if let Some(timer) = self.timer.take()
            && !self.shared.over.get()
        {
            self.handle.remove(timer);
        }
    }
}
