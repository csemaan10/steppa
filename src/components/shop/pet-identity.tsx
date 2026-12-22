import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Icon, IconButton, Modal, Portal, Text, TextInput } from 'react-native-paper';

import { Button } from '@/components/button';
import { TREAT } from '@/components/game/colors';
import { ChoiceArt, GAP, ItemTile, stepsLock, useTileSize } from '@/components/shop/item-tile';
import { IDENTITY_SLOTS } from '@/components/shop/looks-tab';
import { choiceLevel, NAME_LENGTH, type Picks, type WorldDef } from '@/lib/world';
import { glass, useAppTheme } from '@/theme';

/** Species in a row on the sheet. */
const SHEET_COLUMNS = 4;
/** The sheet's margin and padding, either side altogether. */
const SHEET_INSET = 2 * (12 + 16);

/**
 * Who your pet is, under its stage on every tab of the shop: its name (tap it, or the pencil, to
 * rename), its species with a button that brings up a sheet of species to choose from, and your
 * treats. While something's being tried on, that's said instead of the species.
 */
export function PetIdentity({
  def,
  level,
  picks,
  name,
  placeholder,
  onRename,
  onPick,
  trying,
  balance,
  style,
}: {
  def: WorldDef;
  level: number;
  /** What's worn now; the species is among them. */
  picks: Picks;
  /** The saved name, or empty. */
  name: string;
  /** "Your pet", shown when it has no name. */
  placeholder: string;
  onRename: (name: string) => void;
  onPick: (slot: string, choice: string) => void;
  /** The name of what's being tried on, if anything. */
  trying: string | null;
  /** Your treats, on the right (the shop's treat counter). */
  balance?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useAppTheme();
  const muted = theme.colors.onSurfaceVariant;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const [choosing, setChoosing] = useState(false);
  const tile = useTileSize(SHEET_COLUMNS, SHEET_INSET);
  const slot = def.slots.find((s) => IDENTITY_SLOTS.includes(s.id) && s.level <= level);
  const species = slot?.choices.find((c) => c.id === picks[slot.id]);

  function startEditing() {
    setDraft(name);
    setEditing(true);
  }

  function saveName() {
    if (draft.trim() !== name) onRename(draft);
    setEditing(false);
  }

  return (
    <View style={[styles.row, style]}>
      <View style={styles.flex}>
        {editing ? (
          <TextInput
            mode="outlined"
            dense
            autoFocus
            placeholder={placeholder}
            value={draft}
            onChangeText={setDraft}
            onBlur={saveName}
            onSubmitEditing={saveName}
            maxLength={NAME_LENGTH}
            returnKeyType="done"
            accessibilityLabel="Name"
            style={styles.input}
          />
        ) : (
          <View style={styles.nameRow}>
            <Pressable
              onPress={startEditing}
              accessibilityRole="button"
              accessibilityLabel={`${name.trim() || placeholder}, rename`}
              style={styles.shrink}>
              <Text variant="titleMedium" numberOfLines={1} style={[styles.bold, !name.trim() && { color: muted }]}>
                {name.trim() || placeholder}
              </Text>
            </Pressable>
            <IconButton
              icon="pencil"
              size={16}
              onPress={startEditing}
              accessibilityLabel="Rename"
              style={styles.pencil}
            />
          </View>
        )}
        {trying ? (
          <Text variant="labelLarge" numberOfLines={2} style={[styles.bold, { color: TREAT.deep }]}>
            Trying on: {trying}
          </Text>
        ) : slot ? (
          <View style={styles.speciesRow}>
            {species ? <ChoiceArt choice={species} size={18} /> : null}
            <Text variant="bodyMedium" numberOfLines={1} style={[styles.shrink, { color: muted }]}>
              {species?.label ?? slot.title}
            </Text>
            <Pressable
              onPress={() => setChoosing(true)}
              hitSlop={8}
              accessibilityRole="button"
              style={({ pressed }) => pressed && styles.pressed}>
              <Text variant="labelLarge" style={[styles.bold, { color: theme.colors.primary }]}>
                Change {slot.title.toLowerCase()}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>
      {balance}

      {slot ? (
        <Portal>
          {/* A sheet from the bottom of the screen, over the shop (the modal keeps it above the home bar). */}
          <Modal
            visible={choosing}
            onDismiss={() => setChoosing(false)}
            style={styles.sheetPlace}
            contentContainerStyle={[glass(theme, 'strong'), styles.sheet]}>
            <View style={styles.sheetHead}>
              <Icon source="paw" size={20} color={theme.colors.primary} />
              <Text variant="titleMedium" style={[styles.bold, styles.flex]}>
                {slot.title}
              </Text>
              <Button compact onPress={() => setChoosing(false)}>
                Done
              </Button>
            </View>
            <ScrollView contentContainerStyle={styles.grid}>
              {slot.choices.map((choice) => {
                const at = choiceLevel(slot, choice);
                return (
                  <ItemTile
                    key={choice.id}
                    choice={choice}
                    size={tile}
                    worn={picks[slot.id] === choice.id}
                    lock={at > level ? stepsLock(at) : null}
                    fresh={false}
                    // Choosing one closes the sheet, to see the pet change.
                    onPress={() => {
                      onPick(slot.id, choice.id);
                      setChoosing(false);
                    }}
                  />
                );
              })}
            </ScrollView>
          </Modal>
        </Portal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  bold: { fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
  nameRow: { flexDirection: 'row', alignItems: 'center' },
  pencil: { margin: 0 },
  input: { backgroundColor: 'transparent', height: 36 },
  // Wraps "Change species" under the name of the species when the two don't fit beside the treats.
  speciesRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, rowGap: 2 },
  pressed: { opacity: 0.5 },
  sheetPlace: { justifyContent: 'flex-end' },
  sheet: { margin: 12, padding: 16, paddingTop: 8, borderRadius: 28, gap: 8, maxHeight: '70%' },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP, paddingTop: 8, paddingBottom: 4 },
});
