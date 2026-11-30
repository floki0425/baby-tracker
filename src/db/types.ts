// The entry model from the Phase 4 architecture doc, Step 2.

export type Id = string; // UUID made on the phone
export type EpochMs = number; // UTC milliseconds

export interface SyncFields {
  id: Id;
  householdId: Id;
  updatedAt: EpochMs; // phone clock, for last-edit-wins
  updatedBy: Id; // member id
  deletedAt: EpochMs | null;
}

export interface Child extends SyncFields {
  name: string;
  birthDate: string; // 'YYYY-MM-DD', a calendar date, not a time
  dueDate: string | null;
  feedingType: 'breast' | 'bottle' | 'both' | 'unsure' | null;
  colour: string; // a tracker-style palette key, not a hex
  archivedAt: EpochMs | null;
  routine: string[] | null; // the daily checklist's items; null until the parent sets one (R3)
}

export interface EntryBase extends SyncFields {
  childId: Id;
  startedAt: EpochMs;
  endedAt: EpochMs | null; // null while a timer runs
  timeZone: string; // IANA zone, e.g. 'Europe/London'
  note: string | null;
  createdBy: Id;
  dirty?: boolean; // read-only: set when read from SQLite, true until the row reaches the server
}

export type Side = 'left' | 'right';

export type Entry =
  | (EntryBase & { type: 'breastfeed'; details: { segments: { side: Side; startedAt: EpochMs; endedAt: EpochMs | null }[] } })
  | (EntryBase & { type: 'bottle'; details: { contents: 'breast_milk' | 'formula' | 'mixed'; amountMl: number; stashItemId: Id | null } })
  | (EntryBase & { type: 'pump'; details: { leftMl: number | null; rightMl: number | null; totalMl: number } })
  | (EntryBase & { type: 'diaper'; details: { kind: 'wet' | 'dirty' | 'both' | 'dry'; colour: string | null; consistency: string | null } })
  | (EntryBase & { type: 'sleep'; details: { label: 'nap' | 'night' } })
  | (EntryBase & { type: 'growth'; details: { weightG: number | null; lengthMm: number | null; headMm: number | null; source: 'home' | 'clinic' } })
  | (EntryBase & { type: 'vaccination'; details: { name: string; dose: number | null; provider: string | null } })
  | (EntryBase & { type: 'milestone'; details: { title: string; photoPath: string | null } })
  | (EntryBase & { type: 'meal'; details: { meal: MealKind; foods: string[]; eaten: Eaten | null; newFood: boolean; reaction: string | null } })
  | (EntryBase & { type: 'potty'; details: { result: PottyResult; output: 'pee' | 'poop' | 'both' | null; prompted: boolean | null } })
  | (EntryBase & { type: 'routine'; details: { item: string } }); // one ticked checklist item

export type MealKind = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type Eaten = 'none' | 'some' | 'most' | 'all';
export type PottyResult = 'success' | 'accident' | 'nothing';

export type EntryType = Entry['type'];

export interface StashItem extends SyncFields {
  volumeMl: number; // what is left
  pumpedAt: EpochMs;
  location: 'fridge' | 'freezer';
  status: 'stored' | 'used' | 'discarded';
  sourceEntryId: Id | null; // the pump session it came from
}
