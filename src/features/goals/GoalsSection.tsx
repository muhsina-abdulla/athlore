import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { Button, Card, Chip, Icon, ProgressBar, SectionTitle, Txt } from '@/components/ui';
import { GoalPath } from '@/features/goals/GoalPath';
import { GoalSheet } from '@/features/goals/GoalSheet';
import { LinkSessionsSheet } from '@/features/goals/LinkSessionsSheet';
import { MilestoneDetailSheet } from '@/features/goals/MilestoneDetailSheet';
import { MilestoneSheet } from '@/features/goals/MilestoneSheet';
import {
  summarizeGoal,
  useCategoryNames,
  useGoals,
  useMilestones,
  useSessionFacts,
  type MilestoneItem,
} from '@/features/goals/queries';
import { space } from '@/theme/tokens';

// Progress > Goals: each goal with its milestone path.
export function GoalsSection() {
  const goals = useGoals();
  const allMilestones = useMilestones();
  const facts = useSessionFacts();
  const categoryNames = useCategoryNames();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [showCompleted, setShowCompleted] = useState(false);
  const [goalSheet, setGoalSheet] = useState<'new' | 'edit' | null>(null);
  const [milestoneSheet, setMilestoneSheet] = useState<'new' | 'edit' | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [linkingId, setLinkingId] = useState<string | null>(null);

  // A goal with every milestone done moves out of the way, into the completed list.
  const isCompleted = (goalId: string) => {
    const s = summarizeGoal(allMilestones.filter((m) => m.goalId === goalId));
    return s.total > 0 && s.done === s.total;
  };
  const active = goals.filter((g) => !isCompleted(g.id));
  const completed = goals.filter((g) => isCompleted(g.id));

  // A goal seen in progress that then completes (often by itself) would vanish into
  // the collapsed list, so say so for the rest of this visit.
  const seenActive = useRef(new Set<string>());
  const [finishedTitle, setFinishedTitle] = useState<string | null>(null);
  const activeKey = active.map((g) => g.id).join(',');
  const completedKey = completed.map((g) => `${g.id}:${g.title}`).join(',');
  useEffect(() => {
    const justFinished = completed.find((g) => seenActive.current.has(g.id));
    if (justFinished) {
      setFinishedTitle(justFinished.title);
      seenActive.current.delete(justFinished.id);
    }
    active.forEach((g) => seenActive.current.add(g.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey, completedKey]);

  // A completed goal opened from its list, else the chosen active one, else the first.
  const viewed = goals.find((g) => g.id === viewingId) ?? null;
  const goal = viewed ?? active.find((g) => g.id === selectedId) ?? active[0] ?? null;
  const selectGoal = (id: string | null) => {
    setViewingId(null);
    setSelectedId(id);
  };
  const path = goal ? allMilestones.filter((m) => m.goalId === goal.id) : [];
  const summary = summarizeGoal(path);

  // Sheets look their milestone up in the live list, so they reflect changes at once.
  const opened = allMilestones.find((m) => m.id === openId) ?? null;
  const editing = allMilestones.find((m) => m.id === editingId) ?? null;

  const openMilestone = (m: MilestoneItem) => setOpenId(m.id);

  return (
    <>
      {goals.length === 0 ? (
        <EmptyState
          icon="flag"
          title="Set your first goal"
          message="Break it into milestones and follow your path, one step at a time."
          action={{ label: 'Create a goal', primary: true, onPress: () => setGoalSheet('new') }}
        />
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {active.map((g) => (
              <Chip key={g.id} label={g.title} selected={g.id === goal?.id} onPress={() => selectGoal(g.id)} />
            ))}
            <Chip label="New goal" icon="add" onPress={() => setGoalSheet('new')} />
          </ScrollView>

          {finishedTitle ? (
            <Txt variant="caption" color="textSecondary">
              {`${finishedTitle} is complete. It's in Completed goals.`}
            </Txt>
          ) : null}

          {goal ? (
            <>
              <Card>
                <View style={styles.goalTop}>
                  <Txt variant="section" style={styles.flex}>
                    {goal.title}
                  </Txt>
                  <Button title="Edit" variant="quiet" onPress={() => setGoalSheet('edit')} />
                </View>
                <Txt variant="caption" color="textSecondary" style={styles.count}>
                  {summary.total === 0
                    ? 'No milestones yet'
                    : `${summary.done} of ${summary.total} milestones`}
                </Txt>
                {summary.total > 0 ? <ProgressBar value={summary.done / summary.total} /> : null}
              </Card>

              {path.length === 0 ? (
                <Txt variant="bodySm" color="textSecondary">
                  Add the first step on this path.
                </Txt>
              ) : (
                <GoalPath path={path} facts={facts} categoryNames={categoryNames} onPress={openMilestone} />
              )}

              <Button
                title="Add milestone"
                variant={path.length === 0 ? 'primary' : 'secondary'}
                icon="add"
                onPress={() => {
                  setEditingId(null);
                  setMilestoneSheet('new');
                }}
              />
            </>
          ) : (
            <Txt variant="bodySm" color="textSecondary">
              No goals in progress.
            </Txt>
          )}

          {completed.length > 0 ? (
            <View>
              <SectionTitle
                title="Completed goals"
                action={{
                  label: showCompleted ? 'Hide' : `Show ${completed.length}`,
                  onPress: () => setShowCompleted((v) => !v),
                }}
              />
              {showCompleted ? (
                <View style={styles.completed}>
                  {completed.map((g) => (
                    <Card key={g.id} onPress={() => setViewingId(g.id)} accessibilityLabel={`Open ${g.title}`}>
                      <View style={styles.goalTop}>
                        <Icon name="check-circle" color="accent" />
                        <Txt variant="bodySm" style={styles.flex}>
                          {g.title}
                        </Txt>
                      </View>
                    </Card>
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}
        </>
      )}

      <GoalSheet
        visible={goalSheet !== null}
        onClose={() => setGoalSheet(null)}
        goal={goalSheet === 'edit' && goal ? { id: goal.id, title: goal.title } : null}
        onCreated={selectGoal}
        onDeleted={() => selectGoal(null)}
      />

      <MilestoneDetailSheet
        milestone={opened}
        facts={facts}
        categoryNames={categoryNames}
        onClose={() => setOpenId(null)}
        onEdit={(m) => {
          setOpenId(null);
          setEditingId(m.id);
          setMilestoneSheet('edit');
        }}
        onLink={(m) => setLinkingId(m.id)}
      />

      <MilestoneSheet
        visible={milestoneSheet !== null && goal !== null}
        onClose={() => setMilestoneSheet(null)}
        goalId={goal?.id ?? ''}
        milestone={milestoneSheet === 'edit' ? editing : null}
      />

      <LinkSessionsSheet
        visible={linkingId !== null}
        onClose={() => setLinkingId(null)}
        milestoneId={linkingId}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  chips: { gap: space.sm },
  goalTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  count: { paddingBottom: space.sm },
  completed: { gap: space.sm, paddingTop: space.md },
});
