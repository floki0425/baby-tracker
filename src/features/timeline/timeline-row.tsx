import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';

import { ThemedText } from '@/components/themed-text';
import { Radius, Size, Spacing } from '@/constants/theme';
import type { Entry } from '@/db/types';
import { photoUri } from '@/features/records/photo';
import { useSession } from '@/features/account/auth';
import { useFormat } from '@/features/settings/preferences';
import { TrackerBadge } from '@/components/ui/tracker-badge';
import { durationLabel, entryDetail, entryTitle, TRACKER } from '@/features/timeline/describe';
import { useTheme } from '@/hooks/use-theme';
import { toDateKey } from '@/lib/time';

const date = (ms: number) => new Date(ms).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * Time (start, with the end under it when timed), tracker badge, title, key detail; swipe left to delete.
 * `showDate` shows the date instead, for tracker histories that aren't grouped by day.
 * `rail` draws the reference board's line through the badges; first and last stop it at their badge.
 */
export function TimelineRow({
  entry,
  onDelete,
  showDate = false,
  by,
  rail,
  now,
}: {
  entry: Entry;
  /** Left out when this caregiver may not delete it (caregiver roles). */
  onDelete?: (entry: Entry) => void;
  showDate?: boolean;
  /** Who logged it, as initials; given only when the household has 2 caregivers (decision T3). */
  by?: string;
  rail?: { first: boolean; last: boolean };
  /** For a running sleep's elapsed time. */
  now?: number;
}) {
  const theme = useTheme();
  const fmt = useFormat();
  const unsynced = !!useSession() && entry.dirty;
  const clock = fmt.time;
  const timed = entry.endedAt !== entry.startedAt;
  const time = showDate ? date(entry.startedAt) : clock(entry.startedAt);
  const until = !showDate && timed && entry.endedAt ? clock(entry.endedAt) : null;
  // A running entry is listed under Today; say so when it started on an earlier day.
  const earlier =
    !showDate && entry.endedAt === null && now && toDateKey(new Date(entry.startedAt)) !== toDateKey(new Date(now))
      ? new Date(entry.startedAt).toLocaleDateString([], { weekday: 'short' })
      : null;
  const photo = entry.type === 'milestone' ? entry.details.photoPath : null;
  const title = entryTitle(entry);
  const detail =
    entry.type === 'sleep' && entry.endedAt === null && now ? `Asleep · ${durationLabel(now - entry.startedAt)}` : entryDetail(entry, fmt);
  const railColour = `${theme.primary}59`; // ~35% of the action colour, quieter than the badges

  return (
    <ReanimatedSwipeable
      friction={2}
      rightThreshold={40}
      enabled={!!onDelete}
      renderRightActions={(_progress, _translation, swipeable) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Delete ${title}`}
          onPress={() => {
            swipeable.close();
            onDelete?.(entry);
          }}
          style={[styles.delete, { backgroundColor: theme.primary }]}>
          <ThemedText type="headline" themeColor="textOnPrimary">
            Delete
          </ThemedText>
        </Pressable>
      )}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${detail}, ${time}${earlier ? ` ${earlier}` : ''}${until ? ` to ${until}` : ''}${entry.note ? ', has a note' : ''}${photo ? ', has a photo' : ''}${unsynced ? ', not backed up yet' : ''}${by ? `, logged by ${by}` : ''}. Open`}
        accessibilityActions={onDelete ? [{ name: 'delete', label: 'Delete' }] : []}
        onAccessibilityAction={(e) => e.nativeEvent.actionName === 'delete' && onDelete?.(entry)}
        onPress={() => router.push({ pathname: '/entry/[id]', params: { id: entry.id } })}
        style={({ pressed }) => [styles.row, { backgroundColor: pressed ? theme.selected : theme.canvas }]}>
        <View style={showDate ? styles.date : styles.time}>
          <ThemedText type="subhead" themeColor="textSecondary">
            {time}
          </ThemedText>
          {(until || earlier) && (
            <ThemedText type="caption" themeColor="textSecondary">
              {until ? `to ${until}` : earlier}
            </ThemedText>
          )}
        </View>
        <View style={styles.badgeColumn}>
          {rail && (
            <>
              {!rail.first && <View style={[styles.rail, styles.railTop, { backgroundColor: railColour }]} />}
              {!rail.last && <View style={[styles.rail, styles.railBottom, { backgroundColor: railColour }]} />}
            </>
          )}
          <View style={[styles.badgeRing, { backgroundColor: theme.canvas }]}>
            <TrackerBadge tracker={TRACKER[entry.type]} size={36} round />
          </View>
        </View>
        <View style={styles.text}>
          <ThemedText type="headline">{title}</ThemedText>
          <ThemedText type="subhead" themeColor="textSecondary">
            {detail}
          </ThemedText>
        </View>
        {by && (
          <ThemedText type="caption" themeColor="textSecondary">
            {by}
          </ThemedText>
        )}
        {unsynced && <View style={[styles.dot, { backgroundColor: theme.textSecondary }]} />}
        {photo && <Image source={{ uri: photoUri(photo) }} style={styles.thumb} contentFit="cover" />}
        {entry.note && !photo && (
          <ThemedText type="caption" themeColor="textSecondary">
            Note
          </ThemedText>
        )}
      </Pressable>
    </ReanimatedSwipeable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: Size.input + Spacing[12],
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[12],
    paddingHorizontal: Spacing[20],
    paddingVertical: Spacing[8],
  },
  time: { width: 64 },
  date: { width: 96 },
  // The rail runs through the badge column; each row draws its half above and below the badge, so rows join up.
  badgeColumn: { alignSelf: 'stretch', width: 40, alignItems: 'center', justifyContent: 'center', marginVertical: -Spacing[8] },
  rail: { position: 'absolute', width: 2, left: 19 },
  railTop: { top: 0, height: '50%' },
  railBottom: { bottom: 0, height: '50%' },
  badgeRing: { borderRadius: 20, padding: 2 },
  text: { flex: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  thumb: { width: 44, height: 44, borderRadius: Radius.sm },
  delete: { width: 96, alignItems: 'center', justifyContent: 'center' },
});
