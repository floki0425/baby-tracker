import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { DateTimeField } from '@/components/ui/date-time-field';
import { TextField } from '@/components/ui/text-field';
import { Segmented } from '@/components/ui/segmented';
import { Wimi } from '@/features/mascot/wimi';
import { resolveLogTime, TimeChip, TimeChoices, type LogTime } from '@/components/ui/time-chip';
import { VolumeStepper } from '@/components/ui/volume-stepper';
import { useUndoToast } from '@/components/undo-toast';
import { Radius, Size, Spacing } from '@/constants/theme';
import { lastEntry, listEntries } from '@/db/repositories/entries';
import { listStoredStash } from '@/db/repositories/stash';
import type { Child, Side } from '@/db/types';
import { useLiveQuery } from '@/db/use-live-query';
import { useLogFor } from '@/features/children/log-for';
import { childNames } from '@/features/children/selection';
import { useSelectedChild } from '@/features/children/use-children';
import { asBreastfeed, logPastFeed, runningFeed, startFeed, stopFeed } from '@/features/logging/breastfeed';
import { currentSide } from '@/features/logging/breastfeed-timer';
import { AMOUNT, bottlePresets, canUseStash, CONTENTS, lastContents, logBottle, type Bottle } from '@/features/logging/bottle';
import { planStashUse } from '@/features/logging/stash';
import { useFormat } from '@/features/settings/preferences';
import { useNow } from '@/hooks/use-now';
import { useLargeText } from '@/hooks/use-large-text';
import { useTheme } from '@/hooks/use-theme';
import { agoLabel, needsOldTimeConfirm } from '@/lib/time';
import { ozToMl } from '@/lib/units';

const SIDES: { side: Side; label: string }[] = [
  { side: 'left', label: 'Left' },
  { side: 'right', label: 'Right' },
];

const openTimer = (id: string) => router.replace({ pathname: '/timer/[id]', params: { id } });

type Mode = 'breast' | 'bottle';
const MODES = [
  { value: 'breast', label: 'Breast' },
  { value: 'bottle', label: 'Bottle' },
] as const;

/** Feed sheet: Breast starts a timer; Bottle logs an amount at the time chip's time. */
export default function FeedSheet() {
  const theme = useTheme();
  const child = useSelectedChild();
  const forBottle = useLogFor();
  const childId = child?.id;
  const lastFeed = useLiveQuery(
    'entries',
    useCallback((db: SQLiteDatabase) => (childId ? lastEntry(db, childId, ['breastfeed', 'bottle']) : Promise.resolve(null)), [childId]),
  );
  const [chosen, setChosen] = useState<Mode | null>(null);
  const [time, setTime] = useState<LogTime>(null);
  const [timeOpen, setTimeOpen] = useState(false);

  if (!child || lastFeed === undefined) return null;
  // Opens on whichever kind was logged last, so a usual bottle stays 3 taps (PRD AC-1).
  // With no feed yet, feeding setup's answer decides.
  const mode: Mode = chosen ?? (lastFeed ? (lastFeed.type === 'bottle' ? 'bottle' : 'breast') : child.feedingType === 'bottle' ? 'bottle' : 'breast');

  return (
    <ScrollView style={{ backgroundColor: theme.sheet }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <Wimi mood="feeding" size={36} />
        <ThemedText type="title2" accessibilityRole="header" style={styles.title}>
          Feed for {mode === 'bottle' ? forBottle.names : child.name}
        </ThemedText>
        {mode === 'bottle' && <TimeChip value={time} open={timeOpen} onToggle={() => setTimeOpen((o) => !o)} />}
      </View>
      {mode === 'bottle' && forBottle.chips}
      {mode === 'bottle' && timeOpen && <TimeChoices value={time} onChange={setTime} />}
      <Segmented options={MODES} value={mode} onChange={setChosen} />
      {mode === 'breast' ? <BreastPart child={child} /> : <BottlePart child={child} targets={forBottle.targets} time={time} />}
    </ScrollView>
  );
}

function BreastPart({ child }: { child: Child }) {
  const theme = useTheme();
  const large = useLargeText();
  const db = useSQLiteContext();
  const now = useNow();
  const [pastOpen, setPastOpen] = useState(false);
  const last = asBreastfeed(
    useLiveQuery(
      'entries',
      useCallback((d: SQLiteDatabase) => lastEntry(d, child.id, ['breastfeed']), [child.id]),
    ),
  );

  async function onSide(side: Side) {
    const running = await runningFeed(db, child.id);
    if (!running) {
      const entry = await startFeed(db, child, side, resolveLogTime(null));
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      return openTimer(entry.id);
    }
    // One timer per type per child (PRD AC-4).
    Alert.alert('A feed is already running', `Started ${agoLabel(running.startedAt, resolveLogTime(null))}.`, [
      { text: 'Keep current', onPress: () => openTimer(running.id) },
      {
        text: 'Stop it and start new',
        onPress: async () => {
          await stopFeed(db, running, resolveLogTime(null));
          const entry = await startFeed(db, child, side, resolveLogTime(null));
          openTimer(entry.id);
        },
      },
    ]);
  }

  return (
    <>
      {last && (
        <ThemedText type="body" themeColor="textSecondary">
          Last: {currentSide(last.details.segments) === 'left' ? 'Left' : 'Right'}, {agoLabel(last.startedAt, now)}
        </ThemedText>
      )}

      <View style={[styles.sides, large && styles.stacked]}>
        {SIDES.map(({ side, label }) => (
          <Pressable
            key={side}
            accessibilityRole="button"
            accessibilityLabel={`Start feeding on the ${label.toLowerCase()} for ${child.name}`}
            onPress={() => onSide(side)}
            style={({ pressed }) => [styles.side, large && styles.fit, { backgroundColor: pressed ? theme.selected : theme.card, borderColor: theme.border }]}>
            <ThemedText type="title1">{label.charAt(0)}</ThemedText>
            <ThemedText type="headline">{label}</ThemedText>
          </Pressable>
        ))}
      </View>

      {pastOpen ? (
        <PastFeedForm child={child} />
      ) : (
        <Button label="Log a past feed" variant="text" onPress={() => setPastOpen(true)} />
      )}
    </>
  );
}

function BottlePart({ child, targets, time }: { child: Child; targets: Child[]; time: LogTime }) {
  const recent = useLiveQuery(
    'entries',
    useCallback((d: SQLiteDatabase) => listEntries(d, child.id, { limit: 20, types: ['bottle'] }), [child.id]),
  ) as Bottle[] | undefined;
  // The form mounts once the recent bottles are read, so its remembered contents and amount start right.
  return recent ? <BottleForm targets={targets} time={time} recent={recent} /> : null;
}

/** Saves at `targets`: one child, or one bottle each for Both. Presets come from the selected child's bottles. */
function BottleForm({ targets, time, recent }: { targets: Child[]; time: LogTime; recent: Bottle[] }) {
  const db = useSQLiteContext();
  const showUndo = useUndoToast();
  const fmt = useFormat();
  const presets = bottlePresets(recent, fmt.units.volume === 'oz' ? [2, 3, 4].map(ozToMl) : undefined);
  const [contents, setContents] = useState(lastContents(recent));
  const [amount, setAmount] = useState(presets[0]);
  const [saving, setSaving] = useState(false);
  const theme = useTheme();
  const now = useNow();
  const stored = useLiveQuery('stash_items', listStoredStash) ?? [];
  const [fromStash, setFromStash] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  // One stash item can't be split between two logs, so Both skips the stash.
  const stashOffered = canUseStash(contents) && stored.length > 0 && targets.length === 1;
  // The oldest item is preselected; a pick that has since run out falls back to it.
  const chosenId = stored.some((s) => s.id === picked) ? picked! : stored[0]?.id;

  async function save(at: number, takeRest = false) {
    setSaving(true);
    try {
      const stash = stashOffered && fromStash && chosenId ? { stored, chosenId, takeRest } : null;
      const undos = await Promise.all(targets.map((child) => logBottle(db, { child, contents, amountMl: amount, at, stash })));
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      router.back();
      showUndo(`Bottle ${fmt.volume(amount)} logged for ${childNames(targets)}`, () => Promise.all(undos.map((u) => u())));
    } catch {
      setSaving(false);
      Alert.alert("Couldn't save the bottle", 'Please try again.');
    }
  }

  /** Bigger than the chosen item: use all of it, and ask about the rest (UX plan, edge cases). */
  function saveWithStash(at: number) {
    const { shortMl } = stashOffered && fromStash && chosenId ? planStashUse(stored, chosenId, amount, false) : { shortMl: 0 };
    if (shortMl === 0 || stored.length < 2) return save(at);
    Alert.alert(`That item has ${fmt.volume(amount - shortMl)}`, `Take the other ${fmt.volume(shortMl)} from the next oldest?`, [
      { text: 'Just this item', onPress: () => save(at) },
      { text: 'Take the rest', onPress: () => save(at, true) },
    ]);
  }

  function onSave() {
    const at = resolveLogTime(time);
    if (!needsOldTimeConfirm(at, resolveLogTime(null))) return saveWithStash(at);
    Alert.alert('Log for over a week ago?', 'Check the date before saving.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Save', onPress: () => saveWithStash(at) },
    ]);
  }

  return (
    <View style={styles.bottle}>
      <View style={styles.chips} accessibilityLabel="Contents">
        {CONTENTS.map((c) => (
          <Chip key={c.contents} label={c.label} selected={contents === c.contents} onPress={() => setContents(c.contents)} />
        ))}
      </View>
      <View style={styles.chips} accessibilityLabel="Recent amounts">
        {presets.map((ml) => (
          <Chip key={ml} label={fmt.volume(ml)} selected={amount === ml} onPress={() => setAmount(ml)} />
        ))}
      </View>
      <VolumeStepper label="Amount" ml={amount} step={AMOUNT.step} min={AMOUNT.min} max={AMOUNT.max} onChange={setAmount} />
      {stashOffered && (
        <>
          <View style={[styles.switchRow, { borderColor: theme.border }]}>
            <ThemedText type="body" style={styles.label}>
              Use from stash
            </ThemedText>
            <Switch accessibilityLabel="Use from stash" value={fromStash} onValueChange={setFromStash} trackColor={{ true: theme.primary }} />
          </View>
          {fromStash && (
            <View style={styles.chips} accessibilityLabel="Stash item, oldest first">
              {stored.map((item) => (
                <Chip
                  key={item.id}
                  label={`${fmt.volume(item.volumeMl)} · ${item.location === 'fridge' ? 'Fridge' : 'Freezer'} · ${agoLabel(item.pumpedAt, now)}`}
                  selected={item.id === chosenId}
                  onPress={() => setPicked(item.id)}
                />
              ))}
            </View>
          )}
        </>
      )}
      <Button label="Save" onPress={onSave} disabled={saving} />
    </View>
  );
}

const minutes = (text: string) => (/^\d{1,3}$/.test(text.trim()) ? Number(text) : text.trim() === '' ? 0 : NaN);

function PastFeedForm({ child }: { child: Child }) {
  const db = useSQLiteContext();
  const now = useNow();
  const showUndo = useUndoToast();
  const [startedAt, setStartedAt] = useState(now - 30 * 60_000);
  const [left, setLeft] = useState('');
  const [right, setRight] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const l = minutes(left);
    const r = minutes(right);
    const problem =
      Number.isNaN(l) || Number.isNaN(r) || l > 240 || r > 240
        ? 'Enter whole minutes, up to 240 per side.'
        : l + r === 0
          ? 'Enter minutes for at least one side.'
          : startedAt + (l + r) * 60_000 > resolveLogTime(null)
            ? "That feed would end in the future. Choose an earlier start."
            : null;
    setError(problem);
    if (problem) return;
    const undo = await logPastFeed(db, child, startedAt, l, r);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.back();
    showUndo(`Feed logged for ${child.name}`, undo);
  }

  return (
    <View style={styles.past}>
      <DateTimeField label="Started" value={new Date(startedAt)} maximumDate={new Date(now)} onChange={(d) => setStartedAt(d.getTime())} />
      <View style={styles.minutes}>
        <View style={styles.minute}>
          <TextField label="Minutes left" value={left} onChangeText={setLeft} keyboardType="number-pad" maxLength={3} />
        </View>
        <View style={styles.minute}>
          <TextField label="Minutes right" value={right} onChangeText={setRight} keyboardType="number-pad" maxLength={3} />
        </View>
      </View>
      {error && (
        <ThemedText type="subhead" themeColor="primary" accessibilityRole="alert">
          {error}
        </ThemedText>
      )}
      <Button label="Save" onPress={save} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing[20], gap: Spacing[16] },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing[8] },
  title: { flex: 1, minWidth: '60%' },
  bottle: { gap: Spacing[16] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[8] },
  switchRow: { minHeight: Size.input, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: StyleSheet.hairlineWidth },
  sides: { flexDirection: 'row', gap: Spacing[12] },
  stacked: { flexDirection: 'column' },
  fit: { flex: 0 },
  side: {
    flex: 1,
    minHeight: Size.quickLog,
    borderRadius: Radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing[4],
  },
  label: { flexShrink: 1 },
  past: { gap: Spacing[12] },
  minutes: { flexDirection: 'row', gap: Spacing[12] },
  minute: { flex: 1 },
});
