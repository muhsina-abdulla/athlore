import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { SearchField } from '@/components/SearchField';
import { SyncSummary } from '@/components/SyncSummary';
import { Button, Chip, TabScreen, Txt } from '@/components/ui';
import { CategoryFilterSheet } from '@/features/sessions/CategoryFilterSheet';
import { DateRangeSheet } from '@/features/sessions/DateRangeSheet';
import { DraftList } from '@/features/sessions/DraftList';
import {
  formatRange,
  hasActiveFilters,
  NO_FILTERS,
  type HistoryFilters,
} from '@/features/sessions/historyFilter';
import { HistoryList } from '@/features/sessions/HistoryList';
import {
  useCategories,
  useDeletedSessions,
  useDrafts,
  useSessionRows,
} from '@/features/sessions/queries';
import { syncNow } from '@/sync/worker';
import { space } from '@/theme/tokens';

const SEARCH_DELAY_MS = 250;

export default function HistoryScreen() {
  // What is typed, and what the list is actually filtered by. The list waits a
  // moment after the last keystroke so it isn't rebuilt on every letter.
  const [text, setText] = useState('');
  const [filters, setFilters] = useState<HistoryFilters>(NO_FILTERS);
  const [categorySheet, setCategorySheet] = useState(false);
  const [dateSheet, setDateSheet] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((f) => (f.query === text ? f : { ...f, query: text }));
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text]);

  const rows = useSessionRows(filters);
  const drafts = useDrafts();
  const deletedCount = useDeletedSessions().length;
  const categories = useCategories();

  const filtering = hasActiveFilters(filters);
  const categoryLabel =
    filters.categoryIds.length === 0
      ? 'Category'
      : filters.categoryIds.length === 1
        ? (categories.find((c) => c.id === filters.categoryIds[0])?.name ?? 'Category')
        : `Category · ${filters.categoryIds.length}`;
  const dateActive = filters.from !== null || filters.to !== null;

  const clearAll = () => {
    setText('');
    setFilters(NO_FILTERS);
  };

  // Drafts aren't sessions yet, so they only show when nothing is being filtered.
  const showDrafts = drafts.length > 0 && !filtering && text.trim() === '';

  return (
    <TabScreen title="History">
      <SyncSummary />
      <View style={styles.controls}>
        <SearchField
          value={text}
          onChangeText={setText}
          placeholder="Search sessions, techniques, feedback"
        />
        <View style={styles.chips}>
          <Chip
            label={categoryLabel}
            selected={filters.categoryIds.length > 0}
            onPress={() => setCategorySheet(true)}
          />
          <Chip
            label={dateActive ? formatRange(filters.from, filters.to) : 'Date'}
            selected={dateActive}
            onPress={() => setDateSheet(true)}
          />
          {filtering || text.trim() !== '' ? (
            <Button title="Clear all" variant="quiet" onPress={clearAll} />
          ) : null}
          {deletedCount > 0 ? (
            <Chip label={`Deleted · ${deletedCount}`} icon="delete-outline" onPress={() => router.push('/deleted')} />
          ) : null}
        </View>
        {filtering ? (
          <Txt variant="caption" color="textSecondary">
            {`${rows.length} ${rows.length === 1 ? 'session' : 'sessions'} found`}
          </Txt>
        ) : null}
      </View>

      {showDrafts ? <DraftList drafts={drafts} categories={categories} /> : null}

      {rows.length === 0 && filtering ? (
        <EmptyState
          message="No sessions match these filters."
          action={{ label: 'Clear filters', onPress: clearAll }}
        />
      ) : null}

      {rows.length === 0 && !filtering && !showDrafts ? (
        <EmptyState
          message="Your sessions will appear here, grouped by training day."
          action={{ label: 'Log a session', onPress: () => router.push('/log') }}
        />
      ) : null}

      <HistoryList
        rows={rows}
        onOpen={(id) => router.push({ pathname: '/session/[id]', params: { id } })}
        onRetry={() => void syncNow()}
      />

      <CategoryFilterSheet
        visible={categorySheet}
        onClose={() => setCategorySheet(false)}
        selectedIds={filters.categoryIds}
        onChange={(categoryIds) => setFilters((f) => ({ ...f, categoryIds }))}
      />
      <DateRangeSheet
        visible={dateSheet}
        onClose={() => setDateSheet(false)}
        from={filters.from}
        to={filters.to}
        onChange={(from, to) => setFilters((f) => ({ ...f, from, to }))}
      />
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  controls: { gap: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
});
