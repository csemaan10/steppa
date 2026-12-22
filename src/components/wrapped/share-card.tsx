import { useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';

import { CharacterCanvas } from '@/components/character/character-canvas';
import { powerFor } from '@/components/character/rig';
import { BEAT, Reveal } from '@/components/wrapped/reveal';
import { useWrappedCostume, useWrappedTheme, WText } from '@/components/wrapped/themes/parts';
import { Page, useMyLook, type PageProps } from '@/components/wrapped/wrapped-pages';
import { formatSteps } from '@/lib/dates';
import { formatKm } from '@/lib/journeys';
import { WEEKDAYS } from '@/lib/wrapped';
import { useAppTheme } from '@/theme';

/**
 * The last page: the year on one card in the chosen theme, with your character, and the same
 * numbers shared as text through the phone's share sheet (React Native's own Share, so no extra
 * native code).
 */
export function SharePage({ w, play, width }: PageProps) {
  const theme = useAppTheme();
  const { Frame, NextButton } = useWrappedTheme();
  const costume = useWrappedCostume();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const { look, seed } = useMyLook(w);

  const stats = [
    { value: formatSteps(w.total), label: 'steps' },
    { value: `${formatKm(w.km)} km`, label: 'walked' },
    { value: String(w.daysWalked), label: w.daysWalked === 1 ? 'day out' : 'days out' },
    { value: String(w.goalDays), label: w.goalDays === 1 ? 'goal day' : 'goal days' },
    w.best ? { value: formatSteps(w.best.steps), label: 'best day' } : null,
    w.topWeekday !== null ? { value: WEEKDAYS[w.topWeekday]!, label: 'best weekday' } : null,
  ].filter((s): s is { value: string; label: string } => !!s);
  const extras = [
    w.rival ? `Rival: ${w.rival.name}` : null,
    w.pet ? `${w.pet.name ?? 'My pet'} reached level ${w.pet.levelTo}` : null,
  ].filter(Boolean);

  async function share() {
    setBusy(true);
    setFailed(false);
    const lines = [`My Steppa Wrapped ${w.year}`, ...stats.map((s) => `${s.value} ${s.label}`), ...extras];
    try {
      await Share.share({ message: lines.join('\n') }, { dialogTitle: 'Share your year' });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page>
      <Reveal play={play} style={styles.center}>
        <WText kind="title" style={styles.centerText}>
          That&apos;s a wrap
        </WText>
      </Reveal>
      <Reveal play={play} delay={BEAT}>
        <Frame style={styles.card}>
          <WText kind="label" style={{ color: theme.colors.primary }}>
            Steppa Wrapped {w.year}
          </WText>
          <WText kind="headline" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={styles.centerText}>
            {w.profile.display_name}
          </WText>
          {/* As wide as the card's inside: the character stands about half that tall, with room
              either side for its power's beams and bolts. */}
          <CharacterCanvas
            look={look}
            seed={seed}
            width={Math.min(width - 88, 380)}
            animate={play}
            costume={costume}
            motion={costume ? powerFor(costume) : 'cheer'}
          />
          <View style={styles.stats}>
            {stats.map((s) => (
              <View key={s.label} style={styles.stat}>
                <WText
                  kind="strong"
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.6}
                  style={{ color: theme.colors.primary }}>
                  {s.value}
                </WText>
                <WText kind="muted" numberOfLines={2} style={styles.statLabel}>
                  {s.label}
                </WText>
              </View>
            ))}
          </View>
          {extras.length ? (
            <WText kind="muted" style={styles.centerText}>
              {extras.join(' · ')}
            </WText>
          ) : null}
        </Frame>
      </Reveal>
      <Reveal play={play} delay={BEAT * 3} style={styles.shareRow}>
        <NextButton label="Share" icon="share-variant" onPress={share} loading={busy} />
        {failed ? (
          <WText kind="muted" style={[styles.centerText, { color: theme.colors.error }]}>
            Couldn&apos;t share it. Try again?
          </WText>
        ) : null}
      </Reveal>
    </Page>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: 6 },
  centerText: { textAlign: 'center' },
  card: { alignItems: 'center', gap: 6, padding: 20 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12, marginTop: 4 },
  stat: { width: '33.33%', alignItems: 'center', paddingHorizontal: 4 },
  statLabel: { fontSize: 12, lineHeight: 16, textAlign: 'center' },
  shareRow: { gap: 6 },
});
