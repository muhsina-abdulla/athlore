import { and, asc, eq, isNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo } from 'react';

import { db } from '@/db/client';
import {
  categories,
  exerciseSets,
  exercises,
  sessionExercises,
  sessionTypeAssignments,
  sessions,
  sessionTypes,
} from '@/db/schema';
import type { ExerciseSetFact } from '@/features/analytics/exerciseHistory';
import type { StatFact } from '@/features/analytics/stats';

// Every logged session (deleted ones never count) with its category and session types.
export function useStatFacts(): StatFact[] {
  const { data: rows } = useLiveQuery(
    db
      .select({
        id: sessions.id,
        trainingDate: sessions.trainingDate,
        categoryName: categories.name,
        durationMinutes: sessions.durationMinutes,
        rating: sessions.rating,
      })
      .from(sessions)
      .leftJoin(categories, eq(categories.id, sessions.categoryId))
      .where(isNull(sessions.deletedAt))
      .orderBy(asc(sessions.trainingDate)),
  );
  const { data: assigned } = useLiveQuery(
    db
      .select({ sessionId: sessionTypeAssignments.sessionId, name: sessionTypes.name })
      .from(sessionTypeAssignments)
      .innerJoin(sessionTypes, eq(sessionTypes.id, sessionTypeAssignments.sessionTypeId)),
  );

  return useMemo(() => {
    const byId = new Map<string, string[]>();
    for (const a of assigned) byId.set(a.sessionId, [...(byId.get(a.sessionId) ?? []), a.name]);
    return rows.map((r) => ({ ...r, typeNames: byId.get(r.id) ?? [] }));
  }, [rows, assigned]);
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
