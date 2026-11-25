import { useEffect, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Tray, TrayOption, useNow } from '@/components/quit';
import { Button, Card, Row, Screen, SectionHeader, tap, Toggle, TopBar, Txt } from '@/components/ui';
import { askPermission, permissionState, type PermissionState } from '@/lib/notify';
import { quitText, type QuitNotif } from '@/lib/quit-core';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

const shift = (hhmm: string, m: number) => {
  const [h, mm] = hhmm.split(':').map(Number);
  const t = (h * 60 + mm + m + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

function TimeRow({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const btn = { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' } as const;
  return (
    <Row gap={8} style={{ paddingVertical: 6 }}>
      <Txt v="bodyS" color={colors.textSecondary} style={{ flex: 1, minWidth: 0 }} numberOfLines={1}>{label}</Txt>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label} 15 minutes earlier`} onPress={() => { tap(); onChange(shift(value, -15)); }} style={btn}><Txt v="bodyMStrong">−</Txt></Pressable>
      <Txt v="hudM" style={{ width: 58, textAlign: 'center' }}>{value}</Txt>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label} 15 minutes later`} onPress={() => { tap(); onChange(shift(value, 15)); }} style={btn}><Txt v="bodyMStrong">+</Txt></Pressable>
    </Row>
  );
}

function ToggleRow({ label, sub, value, onChange }: { label: string; sub?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Row between style={{ paddingVertical: 6 }}>
      <View style={{ flex: 1, minWidth: 0, paddingRight: 12 }}>
        <Txt v="bodyMStrong">{label}</Txt>
        {sub && <Txt v="bodyS" color={colors.textTertiary}>{sub}</Txt>}
      </View>
      <Toggle label={label} value={value} onChange={onChange} />
    </Row>
  );
}

/** Quit Counter reminders: all optional, private wording by default, quiet hours and pause. */
export default function QuitNotificationSettings() {
  const n = useApp((s) => s.quit.notif);
  const set = useApp((s) => s.setQuitNotif);
  const sample = useApp((s) => s.quit.timers.find((t) => !t.archivedAt));
  const cloud = useApp((s) => s.quit.cloud);
  const setCloud = useApp((s) => s.setQuitCloud);
  const [perm, setPerm] = useState<PermissionState>('undetermined');
  useEffect(() => { permissionState().then(setPerm).catch(() => {}); }, []);
  const now = useNow(60_000);
  const paused = !!n.pausedUntil && n.pausedUntil > now;
  const preview = sample ? quitText(sample, 'milestone', n.privateText, { hours: 168 }) : null;
  const up = (p: Partial<QuitNotif>) => set(p);

  return (
    <Screen>
      <TopBar title="Quit reminders" />
      {Platform.OS === 'web' ? (
        <Card><Txt v="bodyS" color={colors.textSecondary}>Phone notifications work in the mobile app.</Txt></Card>
      ) : perm !== 'granted' ? (
        <Card>
          <Txt v="bodyS" color={colors.textSecondary}>Notifications are off.</Txt>
          <Button label="Allow notifications" kind="secondary" icon="bell" onPress={() => askPermission().then(() => permissionState().then(setPerm))} />
        </Card>
      ) : null}

      <Card>
        <ToggleRow label="Quit Counter notifications" sub="Master switch for everything below" value={n.on} onChange={(on) => up({ on })} />
      </Card>

      {n.on && (
        <>
          <SectionHeader title="What to send" />
          <Card>
            <ToggleRow label="Milestones" sub="Once each, even when the app is closed" value={n.milestones} onChange={(milestones) => up({ milestones })} />
            <ToggleRow label="Morning encouragement" value={n.morning} onChange={(morning) => up({ morning })} />
            {n.morning && <TimeRow label="Morning" value={n.morningTime} onChange={(morningTime) => up({ morningTime })} />}
            <ToggleRow label="Progress update" sub="How close the next milestone is" value={n.progress} onChange={(progress) => up({ progress })} />
            {n.progress && <TimeRow label="Progress" value={n.progressTime} onChange={(progressTime) => up({ progressTime })} />}
            <ToggleRow label="Evening reflection" value={n.evening} onChange={(evening) => up({ evening })} />
            {n.evening && <TimeRow label="Evening" value={n.eveningTime} onChange={(eveningTime) => up({ eveningTime })} />}
            <ToggleRow label="Craving support" sub={n.cravingTimes.length ? `At your tricky times: ${n.cravingTimes.join(', ')}. With an “I’m having an urge” button.` : 'Add your tricky times in your quit plan.'} value={n.cravings} onChange={(cravings) => up({ cravings })} />
            <ToggleRow label="Check-in after a setback" sub="Only after one you recorded. Never assumed from a missed day." value={n.followUps} onChange={(followUps) => up({ followUps })} />
          </Card>

          <SectionHeader title="How often" />
          <Tray label="How often">
            <TrayOption on={n.frequency === 'daily'} onPress={() => up({ frequency: 'daily' })} label="Daily" />
            <TrayOption on={n.frequency === 'often'} onPress={() => up({ frequency: 'often' })} label="3× a week" />
            <TrayOption on={n.frequency === 'weekly'} onPress={() => up({ frequency: 'weekly' })} label="Weekly" />
          </Tray>

          <SectionHeader title="Quiet hours" />
          <Card>
            <TimeRow label="From" value={n.quietStart} onChange={(quietStart) => up({ quietStart })} />
            <TimeRow label="Until" value={n.quietEnd} onChange={(quietEnd) => up({ quietEnd })} />
          </Card>

          <SectionHeader title="Privacy" />
          <Card>
            <ToggleRow label="Private wording" sub="Lock-screen text never says what you’re quitting" value={n.privateText} onChange={(privateText) => up({ privateText })} />
            {preview && (
              <View style={{ flexDirection: 'row', gap: 10, padding: 10, borderRadius: 12, backgroundColor: colors.bgElevated }}>
                <Icon name="bell" size={16} color={colors.textSecondary} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt v="caption" color={colors.textTertiary}>ASCEND · preview</Txt>
                  <Txt v="bodyMStrong" numberOfLines={1}>{preview.title}</Txt>
                  <Txt v="bodyS" color={colors.textSecondary} numberOfLines={1}>{preview.body}</Txt>
                </View>
              </View>
            )}
          </Card>

          <Card>
            {paused ? (
              <>
                <Txt v="bodyS" color={colors.textSecondary}>Paused until {new Date(n.pausedUntil!).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.</Txt>
                <Button label="Resume now" kind="secondary" onPress={() => up({ pausedUntil: null })} />
              </>
            ) : (
              <>
                <Txt v="bodyMStrong">Pause</Txt>
                <Tray label="Pause for">
                  {[1, 3, 7].map((d) => <TrayOption key={d} on={false} label={`${d} day${d > 1 ? 's' : ''}`} onPress={() => up({ pausedUntil: Date.now() + d * 86_400_000 })} />)}
                </Tray>
              </>
            )}
          </Card>
        </>
      )}

      <SectionHeader title="Cloud copy" />
      <Card>
        <ToggleRow label="Keep a private copy in my account" sub="Start times, earlier periods and milestones, visible only to you. Notes and triggers always stay on this phone." value={cloud} onChange={setCloud} />
        {!cloud && <Txt v="caption" color={colors.textTertiary}>Your account copy is removed on next sync.</Txt>}
      </Card>
    </Screen>
  );
}
