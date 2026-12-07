export function privateEmailListenerIds(ids, { authenticatedUserId, isAdmin, activeTab }) {
  return authenticatedUserId && isAdmin && (activeTab === 'accounts' || activeTab === 'security') ? ids : [];
}

export function createDocumentSubscriptionSet(subscribe, publish, reportError) {
  const entries = new Map();
  const values = new Map();
  let disposed = false;
  const emit = () => publish(Object.fromEntries(values));

  return {
    reconcile(ids) {
      if (disposed) return;
      const desired = new Set(ids);
      let changed = false;
      for (const [id, entry] of entries) {
        if (desired.has(id)) continue;
        entry.active = false;
        entry.unsubscribe();
        entries.delete(id);
        changed = values.delete(id) || changed;
      }
      if (changed) emit();
      for (const id of desired) {
        if (entries.has(id)) continue;
        const entry = { active: true, unsubscribe: () => {} };
        entries.set(id, entry);
        entry.unsubscribe = subscribe(id, value => {
          if (!entry.active || disposed) return;
          if (value === undefined) values.delete(id);
          else values.set(id, value);
          emit();
        }, error => {
          if (!entry.active || disposed) return;
          values.delete(id);
          emit();
          reportError(error);
        });
      }
    },
    dispose() {
      disposed = true;
      for (const entry of entries.values()) {
        entry.active = false;
        entry.unsubscribe();
      }
      entries.clear();
      values.clear();
    },
  };
}
