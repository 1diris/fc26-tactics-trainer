/** Hydrate each selected tactic once, without replacing any local edit. */
export class TacticLoadGuard {
  private key: string | null = null;
  private edited = false;
  private applied = false;

  private select(key: string) {
    if (this.key === key) return;
    this.key = key;
    this.edited = false;
    this.applied = false;
  }

  edit(key: string) {
    this.select(key);
    this.edited = true;
  }

  consume(key: string, ready: boolean) {
    this.select(key);
    if (!ready || this.applied) return false;
    this.applied = true;
    return !this.edited;
  }
}