import { and, eq, isNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo } from 'react';

import { db } from '@/db/client';
import { exerciseSets, exercises, sessionExercises, sessions } from '@/db/schema';
import { joinStatFacts, statSessionsQuery, statTypesQuery } from '@/features/analytics/factQueries';
import type { ExerciseSetFact } from '@/features/analytics/exerciseHistory';
import type { StatFact } from '@/features/analytics/stats';

// Every logged session (deleted ones never count) with its category and session types.
export function useStatFacts(): StatFact[] {
  const { data: rows } = useLiveQuery(statSessionsQuery(db));
  const { data: assigned } = useLiveQuery(statTypesQuery(db));
  return useMemo(() => joinStatFacts(rows, assigned), [rows, assigned]);
}

// Every recorded set of every exercise, from sessions that are not deleted.
export function useExerciseSetFacts(): ExerciseSetFact[] {
  const { data } = useLiveQuery(
    db
      .select({
        exerciseId: exercises.id,
        exerciseName: exercises.name,
        sessionId: sessions.id,
        sessionExerciseId: sessionExercises.id,
        trainingDate: sessions.trainingDate,
        setId: exerciseSets.id,
        position: exerciseSets.position,
        kind: exerciseSets.kind,
        isTop: exerciseSets.isTop,
        reps: exerciseSets.reps,
        weight: exerciseSets.weight,
        weightUnit: exerciseSets.weightUnit,
        addedLoad: exerciseSets.addedLoad,
        durationSeconds: exerciseSets.durationSeconds,
        distanceMeters: exerciseSets.distanceMeters,
      })
      .from(exerciseSets)
      .innerJoin(sessionExercises, eq(sessionExercises.id, exerciseSets.sessionExerciseId))
      .innerJoin(exercises, eq(exercises.id, sessionExercises.exerciseId))
      .innerJoin(sessions, eq(sessions.id, sessionExercises.sessionId))
      .where(
        and(
          isNull(sessions.deletedAt),
          isNull(sessionExercises.deletedAt),
          isNull(exerciseSets.deletedAt),
        ),
      ),
  );
  return data;
}
