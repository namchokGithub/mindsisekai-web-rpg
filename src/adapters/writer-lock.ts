export interface WriterLockHandle {
  release(): Promise<void>;
}

export interface WriterLockAdapter {
  acquire(lockName: string): Promise<WriterLockHandle | null>;
}

export class MemoryWriterLockAdapter implements WriterLockAdapter {
  private readonly heldLocks = new Set<string>();

  async acquire(lockName: string): Promise<WriterLockHandle | null> {
    if (this.heldLocks.has(lockName)) {
      return null;
    }
    this.heldLocks.add(lockName);
    let released = false;
    return {
      release: async () => {
        if (!released) {
          released = true;
          this.heldLocks.delete(lockName);
        }
      },
    };
  }
}

export class WebLocksWriterAdapter implements WriterLockAdapter {
  async acquire(lockName: string): Promise<WriterLockHandle | null> {
    if (typeof navigator === 'undefined' || !navigator.locks) {
      // Fallback for non-WebLocks environments; CAS still guards storage revisions.
      return {
        release: async () => undefined,
      };
    }

    return new Promise<WriterLockHandle | null>((resolve) => {
      let settled = false;
      let releaseResolver: (() => void) | null = null;
      const holdPromise = new Promise<void>((res) => {
        releaseResolver = res;
      });

      const requestPromise = navigator.locks.request(
        lockName,
        { mode: 'exclusive', ifAvailable: true },
        (lock) => {
          if (!lock) {
            if (!settled) {
              settled = true;
              resolve(null);
            }
            return;
          }
          let released = false;
          if (!settled) {
            settled = true;
            resolve({
              release: async () => {
                if (!released) {
                  released = true;
                  releaseResolver?.();
                  await requestPromise.catch(() => undefined);
                }
              },
            });
          }
          return holdPromise;
        }
      );

      requestPromise.catch(() => {
        if (!settled) {
          settled = true;
          resolve(null);
        }
      });
    });
  }
}
