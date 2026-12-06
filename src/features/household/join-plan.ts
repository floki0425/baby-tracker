// Joining a household with this phone's own logs (decision O3), as pure functions.

type Row = Record<string, unknown>;
type Id = string;

const MAX_CHILDREN = 2;

export type ChildChoice = { kind: 'merge'; into: Id } | { kind: 'separate' } | { kind: 'leave' };
export interface ChildLite {
  id: Id;
  name: string;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Free child slots left in the household after these choices (2 in R1). */
export const slotsLeft = (theirs: ChildLite[], choices: Record<Id, ChildChoice>) =>
  MAX_CHILDREN - theirs.length - Object.values(choices).filter((c) => c.kind === 'separate').length;

/**
 * Sensible defaults: the same name merges; otherwise a separate child while a slot is free; otherwise
 * merge into their first. Only full access adds children, and a view-only caregiver brings nothing.
 */
export function defaultChoices(mine: ChildLite[], theirs: ChildLite[], role: 'coparent' | 'logger' | 'viewer' = 'coparent'): Record<Id, ChildChoice> {
  const choices: Record<Id, ChildChoice> = {};
  for (const child of mine) {
    const match = theirs.find((t) => same(t.name, child.name));
    if (role === 'viewer') choices[child.id] = { kind: 'leave' };
    else if (match) choices[child.id] = { kind: 'merge', into: match.id };
    else if (role === 'coparent' && slotsLeft(theirs, choices) > 0) choices[child.id] = { kind: 'separate' };
    else choices[child.id] = theirs[0] ? { kind: 'merge', into: theirs[0].id } : { kind: 'leave' };
  }
  return choices;
}

export interface LocalData {
  children: Row[];
  entries: Row[];
  stash: Row[];
}

/**
 * This phone's rows, copied into the joined household with new ids (a row can never change
 * household on the server). Merged children's logs point at the household's child; every log is
 * attributed to the joining caregiver's new member id. Deleted rows are not brought.
 */
export function rehome(data: LocalData, choices: Record<Id, ChildChoice>, ctx: { household: Id; member: Id; now: number; newId: () => Id }): LocalData {
  const live = (r: Row) => r.deleted_at === null || r.deleted_at === undefined;
  const stamp = { household_id: ctx.household, updated_at: ctx.now, updated_by: ctx.member, dirty: 1 };

  const childIds = new Map<Id, Id>();
  const children: Row[] = [];
  for (const c of data.children.filter(live)) {
    const choice = choices[c.id as Id] ?? { kind: 'leave' };
    if (choice.kind === 'merge') childIds.set(c.id as Id, choice.into);
    if (choice.kind === 'separate') {
      const id = ctx.newId();
      childIds.set(c.id as Id, id);
      children.push({ ...c, ...stamp, id });
    }
  }

  const kept = data.entries.filter((e) => live(e) && childIds.has(e.child_id as Id));
  const entryIds = new Map(kept.map((e) => [e.id as Id, ctx.newId()]));
  const stashItems = data.stash.filter(live);
  const stashIds = new Map(stashItems.map((s) => [s.id as Id, ctx.newId()]));

  const entries = kept.map((e) => {
    const details = JSON.parse(String(e.details));
    if (e.type === 'bottle' && details.stashItemId) details.stashItemId = stashIds.get(details.stashItemId) ?? null;
    return {
      ...e,
      ...stamp,
      id: entryIds.get(e.id as Id)!,
      child_id: childIds.get(e.child_id as Id)!,
      created_by: ctx.member,
      details: JSON.stringify(details),
    };
  });

  // The stash belongs to the household, so all of it comes along.
  const stash = stashItems.map((s) => ({
    ...s,
    ...stamp,
    id: stashIds.get(s.id as Id)!,
    source_entry_id: s.source_entry_id ? (entryIds.get(s.source_entry_id as Id) ?? null) : null,
  }));

  return { children, entries, stash };
}

/** Words for the server's refusal codes. */
export function inviteError(message: string): string {
  if (message.includes('BT_INVITE_INVALID')) return "That code doesn't match an invite. Check it and try again.";
  if (message.includes('BT_INVITE_EXPIRED')) return 'This invite has expired or was already used. Ask for a new one.';
  if (message.includes('BT_INVITE_TOO_MANY')) return "Too many codes that didn't match. Try again in an hour.";
  if (message.includes('BT_OWN_INVITE')) return 'This is your own invite. Share it with your partner.';
  if (message.includes('BT_HOUSEHOLD_FULL')) return 'This family has no caregiver slots left.';
  if (message.includes('BT_HAS_HOUSEHOLD')) return 'You share another family with someone. Leave it first, from Family.';
  return "Couldn't join just now. Check your connection and try again.";
}

/** Invite codes as typed or pasted: 6 letters and digits, any case, spaces ignored. */
export const cleanInviteCode = (text: string) => text.replace(/[\s-]/g, '').toUpperCase();
export const isInviteCode = (text: string) => /^[A-Z0-9]{6}$/.test(cleanInviteCode(text));
