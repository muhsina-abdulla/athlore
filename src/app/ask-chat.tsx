// TODO(design): Ask chat
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { db } from '@/db/client';
import { Button, Card, Chip, StackScreen, Txt } from '@/components/ui';
import { TextField } from '@/components/TextField';
import { type AnswerBlock, type BlockLabel } from '@/features/ask/answer';
import { callAsk } from '@/features/ask/client';
import { runAsk } from '@/features/ask/loop';
import { SUGGESTED_QUESTIONS } from '@/features/ask/prompt';
import { clearChat, saveAnswer, saveUserMessage, useChat } from '@/features/ask/repo';
import { statusLine, useAiStatus } from '@/features/ask/status';
import { todayKey } from '@/lib/dates';
import { space } from '@/theme/tokens';

const LABEL_TEXT: Record<Exclude<BlockLabel, 'note'>, string> = {
  recorded: 'Recorded',
  analysis: 'Analysis',
  suggestion: 'Suggestion',
};

const DECLINE: Record<'too_long' | 'off_topic', string> = {
  too_long: 'That is a long one. Try a shorter question about your training.',
  off_topic: 'I can only help with training, so try asking about your sessions, recovery or technique.',
};

const STATUS_NOTICE: Record<string, string> = {
  daily_limit: 'The daily AI limit is reached. Your history and plans still work.',
  busy: 'The AI is busy right now. Try again in a moment.',
  offline: 'You are offline. Ask again once you are connected.',
  not_signed_in: 'Sign in to use the AI.',
  not_configured: 'The AI is not set up yet.',
  provider_down: 'The AI is unavailable right now. Try again later.',
  bad_request: 'Something went wrong with that question. Try rephrasing it.',
};

function note(text: string): AnswerBlock[] {
  return [{ label: 'note', text, sessionIds: [] }];
}

function Block({ block }: { block: AnswerBlock }) {
  return (
    <View style={styles.block}>
      {block.label !== 'note' ? (
        <Txt variant="overline" color="textSecondary">
          {LABEL_TEXT[block.label].toUpperCase()}
        </Txt>
      ) : null}
      <Txt variant="bodySm">{block.text}</Txt>
      {block.sessionIds.length > 0 ? (
        <View style={styles.cites}>
          {block.sessionIds.map((id, i) => (
            <Chip key={id} label={`Session ${i + 1}`} icon="open-in-new" onPress={() => router.push(`/session/${id}`)} />
          ))}
        </View>
      ) : block.uncited ? (
        <Txt variant="caption" color="textTertiary">
          No session cited
        </Txt>
      ) : null}
    </View>
  );
}

export default function AskChatScreen() {
  const chat = useChat();
  const ai = useAiStatus();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  // A ref as well as state: two quick taps both see the old `busy` state before a re-render.
  const sending = useRef(false);
  const [, tick] = useState(0);

  // Counts the "busy" seconds down, and stops once the wait is over.
  useEffect(() => {
    if (ai.status !== 'busy' || ai.retryAt === null) return;
    const retryAt = ai.retryAt;
    const t = setInterval(() => {
      tick((n) => n + 1);
      if (Date.now() >= retryAt) clearInterval(t);
    }, 1000);
    return () => clearInterval(t);
  }, [ai.status, ai.retryAt]);

  async function send(question: string) {
    const q = question.trim();
    if (!q || sending.current) return;
    sending.current = true;
    setText('');
    setBusy(true);
    const history = chat.map((m) => ({ role: m.role, text: m.text }));
    try {
      saveUserMessage(q);
      const outcome = await runAsk({ question: q, history, db, today: todayKey(), call: callAsk });
      useAiStatus.getState().apply(outcome);
      if (outcome.kind === 'answer') {
        saveAnswer(outcome.blocks);
      } else if (outcome.status === 'blocked_off_topic') {
        saveAnswer(note(DECLINE[outcome.response.reason ?? 'off_topic']));
      } else {
        saveAnswer(note(STATUS_NOTICE[outcome.status] ?? STATUS_NOTICE.provider_down));
      }
    } catch {
      // The question is saved; give it a reply instead of leaving it hanging.
      try {
        saveAnswer(note(STATUS_NOTICE.provider_down));
      } catch {
        // Nothing more to do: the database itself is failing.
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  const footer = (
    <View style={styles.footer}>
      <Txt variant="caption" color={ai.status === 'daily_limit' || ai.status === 'provider_down' ? 'danger' : 'textSecondary'}>
        {statusLine(ai)}
      </Txt>
      <View style={styles.inputRow}>
        <View style={styles.input}>
          <TextField value={text} onChangeText={setText} placeholder="Ask about your training" returnKeyType="send" onSubmitEditing={() => send(text)} />
        </View>
        <Button title="Send" onPress={() => send(text)} disabled={text.trim() === ''} loading={busy} />
      </View>
    </View>
  );

  return (
    <StackScreen
      title="Ask"
      footer={footer}
      stickToBottom
    >
      {chat.length === 0 ? (
        <View style={styles.list}>
          <Txt variant="bodySm" color="textSecondary">
            Ask about your sessions, progress or recovery. Answers come from what you recorded, and are labelled.
          </Txt>
          <View style={styles.cites}>
            {SUGGESTED_QUESTIONS.map((q) => (
              <Chip key={q} label={q} onPress={() => send(q)} />
            ))}
          </View>
        </View>
      ) : (
        <View style={styles.list}>
          {chat.map((m) =>
            m.role === 'user' ? (
              <View key={m.id} style={styles.user}>
                <Txt variant="bodySm">{m.text}</Txt>
                <Txt variant="micro" color="textTertiary">
                  {m.createdAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </Txt>
              </View>
            ) : (
              <Card key={m.id}>
                <View style={styles.blocks}>
                  {m.blocks.map((b, i) => (
                    <Block key={i} block={b} />
                  ))}
                </View>
              </Card>
            ),
          )}
          {busy ? (
            <Txt variant="caption" color="textSecondary">
              Looking through your records…
            </Txt>
          ) : null}
          <Button title="Clear chat" variant="quiet" onPress={clearChat} />
        </View>
      )}
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.md },
  user: { alignSelf: 'flex-end', maxWidth: '85%', gap: space.xxs },
  blocks: { gap: space.lg },
  block: { gap: space.xs },
  cites: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  footer: { gap: space.sm },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  input: { flex: 1 },
});
