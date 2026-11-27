import { Link } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ThemedText } from "@/components/themed-text";
import {
  BottomTabInset,
  MaxContentWidth,
  Palette,
  Spacing,
} from "@/constants/theme";

const activity = [
  {
    time: "9:20 AM",
    title: "Bottle feeding",
    detail: "80 mL",
    icon: { ios: "drop.fill", android: "water_drop", web: "water_drop" },
  },
  {
    time: "9:15 AM",
    title: "Diaper change",
    detail: "Wet",
    icon: { ios: "sparkles", android: "auto_awesome", web: "auto_awesome" },
  },
  {
    time: "5:05–9:10 AM",
    title: "Sleep",
    detail: "4h 5m",
    icon: { ios: "moon.fill", android: "bedtime", web: "bedtime" },
  },
] as const;

export default function HomeScreen() {
  return (
    <View style={styles.screen}>
      <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <ThemedText style={styles.eyebrow}>BABYTRACK</ThemedText>
              <ThemedText style={styles.heading}>
                A little tracker for big moments
              </ThemedText>
              <ThemedText themeColor="textSecondary" style={styles.intro}>
                Every small moment, all in one place.
              </ThemedText>
            </View>
            <View style={styles.avatar} accessibilityLabel="BabyTrack heart">
              <SymbolView
                name={{
                  ios: "heart.fill",
                  android: "favorite",
                  web: "favorite",
                }}
                tintColor={Palette.primary}
                size={24}
              />
            </View>
          </View>

          <View style={styles.previewLabel}>
            <View style={styles.previewDot} />
            <ThemedText themeColor="textSecondary" style={styles.previewText}>
              Dashboard preview · sample activity
            </ThemedText>
          </View>

          <View style={styles.summaryCard}>
            <View style={styles.summaryHeader}>
              <View style={styles.headerCopy}>
                <ThemedText style={styles.sectionEyebrow}>
                  TODAY AT A GLANCE
                </ThemedText>
                <ThemedText style={styles.sectionTitle}>
                  Little moments add up
                </ThemedText>
              </View>
              <SymbolView
                name={{
                  ios: "sun.max.fill",
                  android: "wb_sunny",
                  web: "wb_sunny",
                }}
                tintColor={Palette.accent}
                size={26}
              />
            </View>
            <View style={styles.statsRow}>
              <View style={styles.stat}>
                <ThemedText style={styles.statValue}>3</ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.statLabel}>
                  Activities
                </ThemedText>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.stat}>
                <ThemedText style={styles.statValue}>80 mL</ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.statLabel}>
                  Last feed
                </ThemedText>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.stat}>
                <ThemedText style={styles.statValue}>4h 5m</ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.statLabel}>
                  Sleep
                </ThemedText>
              </View>
            </View>
          </View>

          <View style={styles.sectionHeadingRow}>
            <View>
              <ThemedText style={styles.sectionEyebrow}>
                THE DAILY STORY
              </ThemedText>
              <ThemedText style={styles.sectionTitle}>
                Activity timeline
              </ThemedText>
            </View>
            <View style={styles.todayPill}>
              <ThemedText style={styles.todayText}>Today</ThemedText>
            </View>
          </View>

          <View style={styles.timelineCard}>
            {activity.map((item, index) => (
              <View key={item.title} style={styles.activityRow}>
                <View style={styles.timelineRail}>
                  <View style={styles.activityIcon}>
                    <SymbolView
                      name={item.icon}
                      tintColor={Palette.accent}
                      size={22}
                    />
                  </View>
                  {index < activity.length - 1 && (
                    <View style={styles.timelineLine} />
                  )}
                </View>
                <View style={styles.activityContent}>
                  <ThemedText style={styles.activityTitle}>
                    {item.title}
                  </ThemedText>
                  <ThemedText
                    themeColor="textSecondary"
                    style={styles.activityTime}
                  >
                    {item.time}
                  </ThemedText>
                </View>
                <View style={styles.detailPill}>
                  <ThemedText style={styles.detailText}>
                    {item.detail}
                  </ThemedText>
                </View>
              </View>
            ))}
          </View>

          <Link href="/explore" asChild>
            <Pressable
              style={({ pressed }) => [
                styles.exploreButton,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Explore the app"
            >
              <ThemedText style={styles.exploreButtonText}>
                Explore the app
              </ThemedText>
              <SymbolView
                name={{
                  ios: "arrow.right",
                  android: "arrow_forward",
                  web: "arrow_forward",
                }}
                tintColor={Palette.primary}
                size={18}
              />
            </Pressable>
          </Link>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Palette.cream },
  safeArea: { flex: 1 },
  content: {
    width: "100%",
    maxWidth: MaxContentWidth,
    alignSelf: "center",
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
    paddingBottom: BottomTabInset + Spacing.five,
    gap: Spacing.four,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: Spacing.two,
  },
  headerCopy: { flex: 1 },
  eyebrow: {
    color: Palette.darkBrown,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 2,
    marginBottom: Spacing.two,
  },
  heading: {
    color: Palette.darkBrown,
    fontSize: 31,
    lineHeight: 38,
    fontWeight: "700",
  },
  intro: { fontSize: 15, lineHeight: 22, marginTop: Spacing.two },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Palette.white,
    alignItems: "center",
    justifyContent: "center",
  },
  previewLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
  },
  previewDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: Palette.accent,
  },
  previewText: { fontSize: 13, lineHeight: 19 },
  summaryCard: {
    backgroundColor: Palette.peach,
    borderRadius: 28,
    padding: Spacing.four,
    gap: Spacing.four,
  },
  summaryHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: Spacing.two,
  },
  sectionEyebrow: {
    color: Palette.darkBrown,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.5,
    marginBottom: Spacing.one,
  },
  sectionTitle: {
    color: Palette.darkBrown,
    fontSize: 21,
    lineHeight: 28,
    fontWeight: "700",
  },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Palette.warmWhite,
    borderRadius: 20,
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.two,
  },
  stat: { flex: 1, alignItems: "center", gap: Spacing.one },
  statValue: { color: Palette.darkBrown, fontSize: 18, fontWeight: "700" },
  statLabel: { fontSize: 12, lineHeight: 17 },
  statDivider: { height: 35, width: 1, backgroundColor: Palette.peach },
  sectionHeadingRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: Spacing.two,
  },
  todayPill: {
    backgroundColor: Palette.white,
    borderRadius: 18,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  todayText: { color: Palette.darkBrown, fontSize: 13, fontWeight: "700" },
  timelineCard: {
    backgroundColor: Palette.warmWhite,
    borderRadius: 28,
    padding: Spacing.four,
  },
  activityRow: {
    flexDirection: "row",
    minHeight: 82,
    alignItems: "flex-start",
  },
  timelineRail: { width: 52, alignItems: "center", alignSelf: "stretch" },
  activityIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Palette.white,
    alignItems: "center",
    justifyContent: "center",
  },
  timelineLine: {
    width: 2,
    flex: 1,
    backgroundColor: Palette.peach,
    marginVertical: Spacing.one,
  },
  activityContent: {
    flex: 1,
    paddingLeft: Spacing.two,
    paddingTop: Spacing.one,
  },
  activityTitle: {
    color: Palette.darkBrown,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: "700",
  },
  activityTime: { fontSize: 13, lineHeight: 19, marginTop: Spacing.one },
  detailPill: {
    backgroundColor: Palette.peach,
    borderRadius: 15,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
    marginTop: Spacing.one,
  },
  detailText: { color: Palette.darkBrown, fontSize: 12, fontWeight: "700" },
  exploreButton: {
    minHeight: 54,
    borderRadius: 27,
    backgroundColor: Palette.white,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
  },
  exploreButtonText: {
    color: Palette.primary,
    fontSize: 16,
    fontWeight: "700",
  },
  pressed: { opacity: 0.75 },
});
