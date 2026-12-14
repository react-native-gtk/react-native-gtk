//! A ring buffer an app's thread writes its marks to, as sysprof's
//! `MappedRingBuffer` lays it out: a memfd of a header page, the reader's and
//! writer's positions, then the body, which the reader maps twice, end to
//! end, so that what wraps around reads as one piece. The app maps it as
//! its writer once the automation tool sends it the memfd.

// Memory the app writes while the automation tool reads it, which no safe API
// maps or reads.
#![allow(unsafe_code)]

use std::io;
use std::os::fd::{AsFd, BorrowedFd, OwnedFd};
use std::ptr::{self, NonNull};
use std::sync::atomic::{AtomicU32, Ordering};

use rustix::fs::{MemfdFlags, ftruncate, memfd_create};
use rustix::mm::{MapFlags, ProtFlags, mmap, munmap};

/// The header's fields: where the reader is, where the writer is, where the
/// body starts, and how long it is, in bytes.
const HEAD: usize = 0;
const TAIL: usize = 4;
const OFFSET: usize = 8;
const SIZE: usize = 12;

/// A ring, mapped as `[header | body | body]`.
pub struct Ring {
    memfd: OwnedFd,
    map: NonNull<u8>,
    page_size: usize,
    body_size: usize,
}

// SAFETY: the mapping is the ring's own, which only its reader, on one thread
// at a time, reads.
unsafe impl Send for Ring {}

impl Ring {
    /// A new ring with a body of `body_size` bytes, a whole number of pages.
    ///
    /// # Errors
    ///
    /// If its memfd can't be made or mapped.
    pub fn new(body_size: usize) -> io::Result<Self> {
        let page_size = rustix::param::page_size();
        assert!(body_size.is_multiple_of(page_size));
        let header_and_body = page_size + body_size;
        let memfd = memfd_create("rngtk-automation-ring", MemfdFlags::CLOEXEC)?;
        ftruncate(&memfd, header_and_body as u64)?;
        // SAFETY: a new mapping, at an address of the kernel's choosing, of
        // the whole file and one more body's length past it, which the
        // second mapping replaces.
        let map = unsafe {
            mmap(
                ptr::null_mut(),
                header_and_body + body_size,
                ProtFlags::READ | ProtFlags::WRITE,
                MapFlags::SHARED,
                &memfd,
                0,
            )?
        };
        // SAFETY: maps the body again over the end of the first mapping,
        // which is ours, so that the body wraps around.
        let second = unsafe {
            mmap(
                map.cast::<u8>().add(header_and_body).cast(),
                body_size,
                ProtFlags::READ | ProtFlags::WRITE,
                MapFlags::SHARED | MapFlags::FIXED,
                &memfd,
                page_size as u64,
            )
        };
        let map = NonNull::new(map.cast::<u8>()).expect("mmap returns no null mapping");
        let ring = Self {
            memfd,
            map,
            page_size,
            body_size,
        };
        second?;
        ring.header(HEAD).store(0, Ordering::SeqCst);
        ring.header(TAIL).store(0, Ordering::SeqCst);
        ring.header(OFFSET).store(
            u32::try_from(page_size).expect("a page's size fits in 32 bits"),
            Ordering::SeqCst,
        );
        ring.header(SIZE).store(
            u32::try_from(body_size).expect("a ring's body fits in 32 bits"),
            Ordering::SeqCst,
        );
        Ok(ring)
    }

    /// The memfd the app maps as the writer.
    pub fn memfd(&self) -> BorrowedFd<'_> {
        self.memfd.as_fd()
    }

    /// A field of the header, which the app's thread changes too.
    fn header(&self, field: usize) -> &AtomicU32 {
        // SAFETY: the header page is mapped for the ring's life, aligned to a
        // page, and its fields are only ever accessed atomically.
        unsafe { AtomicU32::from_ptr(self.map.as_ptr().add(field).cast()) }
    }

    /// Reads what the writer has written since the last drain, one frame at
    /// a time: `read` takes what is left and says how long its frame is, or
    /// `None` if it can't read one, which leaves the rest unread.
    pub fn drain(&self, mut read: impl FnMut(&[u8]) -> Option<usize>) {
        let body_size = u32::try_from(self.body_size).expect("a ring's body fits in 32 bits");
        let mut head = self.header(HEAD).load(Ordering::SeqCst);
        let mut tail = self.header(TAIL).load(Ordering::SeqCst);
        if head >= body_size || tail >= body_size {
            return;
        }
        if tail < head {
            tail += body_size;
        }
        while head < tail {
            let available = (tail - head) as usize;
            // SAFETY: the body is mapped twice, so the bytes from any position
            // in the first to as far past it as the body is long are mapped.
            // The writer has written them and moves on only past the head,
            // which this reader alone moves.
            let bytes = unsafe {
                std::slice::from_raw_parts(
                    self.map.as_ptr().add(self.page_size + head as usize),
                    available,
                )
            };
            let Some(length) = read(bytes) else {
                return;
            };
            if length == 0 || length > available {
                return;
            }
            head += u32::try_from(length).expect("a frame is shorter than the body");
            let new_head = if head >= body_size {
                head - body_size
            } else {
                head
            };
            self.header(HEAD).store(new_head, Ordering::SeqCst);
        }
    }
}

impl Drop for Ring {
    fn drop(&mut self) {
        // SAFETY: the ring's own mapping, which nothing borrows past it.
        let _ = unsafe {
            munmap(
                self.map.as_ptr().cast(),
                self.page_size + 2 * self.body_size,
            )
        };
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Writes a frame as the app's writer does, at the tail, which wraps.
    fn write(ring: &Ring, frame: &[u8]) {
        let tail = ring.header(TAIL).load(Ordering::SeqCst) as usize;
        // SAFETY: the test's own ring, written within its double mapping.
        unsafe {
            ptr::copy_nonoverlapping(
                frame.as_ptr(),
                ring.map.as_ptr().add(ring.page_size + tail),
                frame.len(),
            );
        }
        let tail = (tail + frame.len()) % ring.body_size;
        ring.header(TAIL)
            .store(u32::try_from(tail).unwrap(), Ordering::SeqCst);
    }

    #[test]
    fn it_reads_frames_in_order_across_the_end_of_the_body() {
        let page = rustix::param::page_size();
        let ring = Ring::new(page).unwrap();
        // Frames that don't divide the body, so some straddle its end.
        let frame = |byte: u8| vec![byte; 72];
        let frames_per_body = page / 72;
        let mut read = Vec::new();
        // Twice round the body, a few frames at a time.
        for round in 0..2 * frames_per_body / 3 {
            for i in 0..3 {
                write(&ring, &frame(u8::try_from((round * 3 + i) % 251).unwrap()));
            }
            ring.drain(|bytes| {
                read.push(bytes[..72].to_vec());
                Some(72)
            });
        }
        let expected: Vec<_> = (0..read.len())
            .map(|i| frame(u8::try_from(i % 251).unwrap()))
            .collect();
        assert_eq!(read, expected);
    }
}
