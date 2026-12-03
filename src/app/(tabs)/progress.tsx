// TODO(design): Progress
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Segmented } from '@/components/Segmented';
import { TabScreen } from '@/components/ui';
import { OverviewSection } from '@/features/analytics/OverviewSection';
import { BodySection } from '@/features/body/BodySection';
import { GoalsSection } from '@/features/goals/GoalsSection';

type Section = 'overview' | 'goals' | 'body';

const SECTIONS: { key: Section; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'goals', label: 'Goals' },
  { key: 'body', label: 'Body' },
];

// "How am I doing?": the numbers from your history, your goals and milestone paths, and
// the injuries or limitations you are working around.
export default function ProgressScreen() {
  // Other screens can open a section directly, e.g. Home's milestone card opens Goals.
  // `at` changes on every such request, so it applies again after switching sections.
  const params = useLocalSearchParams<{ section?: string; at?: string }>();
  const requested = SECTIONS.find((s) => s.key === params.section)?.key;
  const [chosen, setChosen] = useState<Section | null>(null);
  const [lastRequest, setLastRequest] = useState(params.at);
  if (params.at !== lastRequest) {
    setLastRequest(params.at);
    setChosen(null);
  }
  const section = chosen ?? requested ?? 'overview';
  const setSection = setChosen;

  return (
    <TabScreen title="Progress">
      <Segmented options={SECTIONS} value={section} onChange={setSection} />
      {section === 'overview' ? <OverviewSection /> : null}
      {section === 'goals' ? <GoalsSection /> : null}
      {section === 'body' ? <BodySection /> : null}
    </TabScreen>
  );
}
