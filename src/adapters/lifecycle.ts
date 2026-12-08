export interface LifecycleAdapter {
  subscribe(onHidden: () => void): () => void;
}

export class BrowserLifecycleAdapter implements LifecycleAdapter {
  subscribe(onHidden: () => void): () => void {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
      return () => undefined;
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        onHidden();
      }
    };

    const handlePageHide = () => {
      onHidden();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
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
