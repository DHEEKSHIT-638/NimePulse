'use client';

import { useEffect, useRef } from 'react';
import { DayScheduleGroup, ScheduleEvent, AppNotification } from '@/lib/types/schedule';
import { UserTrackingRecord } from '@/lib/types/library';
import { findUpcomingSequel, isAnimeCompletelyAired } from '@/lib/domain/airingStatus';
import { useSettings } from '@/components/providers/SettingsProvider';

function showSystemNotification(
  title: string,
  body: string,
  icon: string | undefined,
  url: string
): void {
  if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') {
    return;
  }
  const notifOptions = {
    body,
    icon: icon || '/icon-192x192.png',
    badge: '/notification-badge.png',
    data: { url }
  };

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.ready
      .then((reg) => reg.showNotification(title, notifOptions))
      .catch(() => {
        try {
          new Notification(title, notifOptions);
        } catch {}
      });
  } else {
    try {
      new Notification(title, notifOptions);
    } catch {}
  }
}

export function useAiringAlerts(onNewNotification?: () => void) {
  const { settings, isLoaded } = useSettings();
  const runningRef = useRef(false);
  const enableAirAlerts = settings?.enableAirAlerts !== false;
  const enableSeriesFinishedAlerts = settings?.enableSeriesFinishedAlerts !== false;
  const notifyWindowSec = Math.max(1, settings?.notifyHoursBefore ?? 1) * 3600;

  useEffect(() => {
    if (!isLoaded) return;

    const checkAlerts = async () => {
      if (runningRef.current) return;
      if (!enableAirAlerts && !enableSeriesFinishedAlerts) return;
      runningRef.current = true;

      try {
        const [notifRes, schedRes, libRes] = await Promise.all([
          fetch('/api/notifications', { cache: 'no-store' }),
          enableAirAlerts
            ? fetch('/api/schedule?trackedOnly=true', { cache: 'no-store' })
            : Promise.resolve(null),
          enableSeriesFinishedAlerts
            ? fetch('/api/library', { cache: 'no-store' })
            : Promise.resolve(null)
        ]);

        if (!notifRes.ok) return;
        const notifData = await notifRes.json();
        const existingNotifications: AppNotification[] = notifData.notifications || [];
        let createdAny = false;

        // 1. Check tracked anime airing episodes today
        if (schedRes && schedRes.ok) {
          const data = await schedRes.json();
          const days: DayScheduleGroup[] = data.days || [];
          const todayGroup = days.find((d) => d.isToday);

          if (todayGroup?.events?.length) {
            const nowUnix = Math.floor(Date.now() / 1000);
            for (const event of todayGroup.events as ScheduleEvent[]) {
              // Respect configured notifyHoursBefore window (and include recently aired within last 6h)
              const timeUntilSec = event.airingAtUnix - nowUnix;
              if (timeUntilSec > notifyWindowSec || timeUntilSec < -6 * 3600) {
                continue;
              }
              const alreadyNotified = existingNotifications.some(
                (n) =>
                  n.animeId === event.animeId &&
                  n.type === 'EPISODE_AIRING' &&
                  n.episodeNumber === event.episodeNumber
              );
              if (alreadyNotified) continue;

              const postRes = await fetch('/api/notifications', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  animeId: event.animeId,
                  animeTitle: event.animeTitle,
                  episodeNumber: event.episodeNumber,
                  type: 'EPISODE_AIRING',
                  title: `Episode ${event.episodeNumber} Airing Today!`,
                  message: `${event.animeTitle} Episode ${event.episodeNumber} broadcasts today at ${event.localTimeString} in your local timezone (${data.timezone || 'Local'}).`
                })
              });
              const postData = postRes.ok ? await postRes.json().catch(() => null) : null;
              if (postData?.created !== false) {
                showSystemNotification(
                  `NimePulse: ${event.animeTitle}`,
                  `Episode ${event.episodeNumber} broadcasts today at ${event.localTimeString} in your local timezone!`,
                  event.animeCover,
                  `/anime/${event.animeId}`
                );
                createdAny = true;
              }
            }
          }
        }

        // 2. Check tracked anime that have finished airing completely
        if (libRes && libRes.ok) {
          const libData = await libRes.json();
          const records: UserTrackingRecord[] = libData.library || [];

          for (const rec of records) {
            if (!rec.anime) continue;
            if (rec.status === 'COMPLETED' || rec.status === 'DROPPED') continue;
            if (!isAnimeCompletelyAired(rec.anime)) continue;

            const alreadyNotified = existingNotifications.some(
              (n) => n.animeId === rec.animeId && n.type === 'SERIES_FINISHED'
            );
            if (alreadyNotified) continue;

            const title = rec.anime.canonicalTitle || rec.anime.titles.english || rec.anime.titles.romaji;
            const epText = rec.anime.episodesAnnounced
              ? `All ${rec.anime.episodesAnnounced} episodes`
              : 'All episodes';
            const sequel = findUpcomingSequel(rec.anime);
            const sequelNote = sequel ? ` Upcoming sequel announced: ${sequel.title}.` : '';

            const postRes = await fetch('/api/notifications', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                animeId: rec.animeId,
                animeTitle: title,
                type: 'SERIES_FINISHED',
                title: `Finished Airing: ${title}`,
                message: `${epText} of ${title} have finished airing. Find it in your Finished Airing filter.${sequelNote}`
              })
            });
            const postData = postRes.ok ? await postRes.json().catch(() => null) : null;
            if (postData?.created !== false) {
              showSystemNotification(
                `Finished Airing: ${title}`,
                `${epText} have finished airing.${sequelNote || ' Ready to binge in your Finished Airing filter!'}`,
                rec.anime.coverImage?.large || rec.anime.coverImage?.extraLarge,
                `/library?tab=FULLY_AIRED`
              );
              createdAny = true;
            }
          }
        }

        if (createdAny) {
          onNewNotification?.();
        }
      } catch {
        // Background check failed gracefully
      } finally {
        runningRef.current = false;
      }
    };

    const timer = setTimeout(checkAlerts, 1500);
    const onRefresh = () => {
      void checkAlerts();
    };
    window.addEventListener('nimepulse:refresh', onRefresh);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('nimepulse:refresh', onRefresh);
    };
  }, [isLoaded, enableAirAlerts, enableSeriesFinishedAlerts, notifyWindowSec, onNewNotification]);
}
