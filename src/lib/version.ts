export interface AppReleaseInfo {
  version: string;
  versionCode: number;
  minSupportedApkVersionCode: number;
  releaseDate: string;
  title: string;
  highlights: string[];
  apkDownloadUrl: string | null;
}

/**
 * Canonical release metadata read by BOTH the Web App (Update Notifier)
 * and the upcoming Android APK shell (/api/version).
 * Bump `version` + `versionCode` + `highlights` whenever publishing user-facing updates.
 */
export const APP_RELEASE: AppReleaseInfo = {
  version: '1.2.0',
  versionCode: 120,
  minSupportedApkVersionCode: 100,
  releaseDate: '2026-11-30',
  title: 'Recent Search Memory, OVA Grouping & Faster Loading',
  highlights: [
    'Recent Searches now save right inside the search bar so you can re-open long titles in one tap.',
    'OVAs and OADs now appear in their own category block alongside Sequels, Prequels, and Movies.',
    'Faster page loading on Schedule and Explore plus dedicated offline fallback support.',
    'Live release alerts ready for both web browsers and upcoming mobile APK builds.'
  ],
  apkDownloadUrl: null
};
