export interface LifecycleAdapter {
  subscribe(onHidden: () => void): () => void;
}

export class BrowserLifecycleAdapter implements LifecycleAdapter {
  subscribe(onHidden: () => void): () => void {
    if (typeof window === 'undefined') {
      return () => undefined;
    }

    // Only pause/checkpoint on page unload/navigation (pagehide), not on tab switch (visibilitychange).
    const handlePageHide = () => {
      onHidden();
    };

    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.removeEventListener('pagehide', handlePageHide);
    };
  }
}

export class ManualLifecycleAdapter implements LifecycleAdapter {
  private readonly listeners = new Set<() => void>();

  subscribe(onHidden: () => void): () => void {
    this.listeners.add(onHidden);
    return () => {
      this.listeners.delete(onHidden);
    };
  }

  triggerHidden(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }
}
